import { onCall, HttpsError } from 'firebase-functions/v2/https';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

initializeApp();

const EQUAL_ADMIN_ROLES = ['Founder', 'Co-Founder', 'CEO'];

function assertAdmin(request) {
  if (!request.auth || request.auth.token?.isAdmin !== true) {
    throw new HttpsError(
      'permission-denied',
      'Unauthorized: Founder, Co-Founder, or CEO privileges required.'
    );
  }
}

/**
 * Atomically approves a join request, generates BP-YYYY-0001, creates user & id_card records,
 * and sets Custom Claims if designation is Founder, Co-Founder, or CEO.
 */
export const approveJoinRequest = onCall(async (request) => {
  assertAdmin(request);

  const { requestId, designation, publicPhotoUrl } = request.data || {};
  if (!requestId || typeof designation !== 'string' || !designation.trim()) {
    throw new HttpsError('invalid-argument', 'requestId and designation are required.');
  }

  const cleanDesignation = designation.trim();
  const db = getFirestore();
  const auth = getAuth();

  const reqRef = db.collection('join_requests').doc(requestId);
  const counterRef = db.collection('company_settings').doc('counters');

  const result = await db.runTransaction(async (tx) => {
    const reqSnap = await tx.get(reqRef);
    if (!reqSnap.exists) {
      throw new HttpsError('not-found', 'Join request not found.');
    }
    const appData = reqSnap.data();
    if (appData.status === 'approved') {
      throw new HttpsError('already-exists', 'Application is already approved.');
    }

    const counterSnap = await tx.get(counterRef);
    const nextSeq = (counterSnap.exists ? counterSnap.data().memberSeq || 0 : 0) + 1;
    const yr = new Date().getUTCFullYear();
    const memberCode = `BP-${yr}-${String(nextSeq).padStart(4, '0')}`;

    tx.set(counterRef, { memberSeq: nextSeq }, { merge: true });
    tx.update(reqRef, {
      status: 'approved',
      designation: cleanDesignation,
      reviewed_by: request.auth.uid,
      reviewed_at: FieldValue.serverTimestamp(),
    });

    const targetUid = appData.user_id || reqSnap.id;
    const role = EQUAL_ADMIN_ROLES.includes(cleanDesignation) ? cleanDesignation : 'Member';

    const userRecord = {
      uid: targetUid,
      member_code: memberCode,
      full_name: appData.full_name,
      email: appData.email,
      phone: appData.phone || '',
      department: appData.department,
      college_name: appData.college_name || '',
      year_of_study: appData.year_of_study || '',
      qualification: appData.qualification || '',
      skills: appData.skills || '',
      interests: appData.interests || '',
      designation: cleanDesignation,
      role,
      bio: appData.introduction || '',
      photo_url: publicPhotoUrl || appData.photo_url || null,
      status: 'approved',
      is_active: true,
      joining_date: new Date().toISOString().slice(0, 10),
      updated_at: FieldValue.serverTimestamp(),
      created_at: FieldValue.serverTimestamp(),
    };

    tx.set(db.collection('users').doc(targetUid), userRecord, { merge: true });
    tx.set(db.collection('id_cards').doc(memberCode), {
      member_code: memberCode,
      user_id: targetUid,
      full_name: appData.full_name,
      designation: cleanDesignation,
      department: appData.department,
      photo_url: userRecord.photo_url,
      issued_at: FieldValue.serverTimestamp(),
      issued_by: request.auth.uid,
    });

    return { member: userRecord, targetUid, role, appUserId: appData.user_id };
  });

  if (result.appUserId && EQUAL_ADMIN_ROLES.includes(result.role)) {
    await auth.setCustomUserClaims(result.appUserId, {
      isAdmin: true,
      role: result.role,
    });
  }

  await Promise.all([
    db.collection('notifications').add({
      recipient_id: result.appUserId || null,
      title: 'Membership Approved!',
      message: `Welcome to BioPulse, ${result.member.full_name}! Member ID: ${result.member.member_code} (${cleanDesignation}).`,
      type: 'success',
      is_read: false,
      created_by: request.auth.uid,
      created_at: FieldValue.serverTimestamp(),
    }),
    db.collection('activity_logs').add({
      actor_id: request.auth.uid,
      actor_name: request.auth.token.name || request.auth.token.email || 'Admin',
      actor_role: request.auth.token.role || 'Admin',
      action: 'APPROVED_MEMBER',
      target_type: 'users',
      target_id: result.targetUid,
      details: `Approved ${result.member.full_name} (${result.member.member_code}) as ${cleanDesignation}`,
      created_at: FieldValue.serverTimestamp(),
    }),
  ]);

  return { success: true, member: result.member };
});

/**
 * Rejects a join request and logs activity.
 */
export const rejectJoinRequest = onCall(async (request) => {
  assertAdmin(request);
  const { requestId } = request.data || {};
  if (!requestId) {
    throw new HttpsError('invalid-argument', 'requestId is required.');
  }

  const db = getFirestore();
  const reqRef = db.collection('join_requests').doc(requestId);
  const snap = await reqRef.get();
  if (!snap.exists) {
    throw new HttpsError('not-found', 'Join request not found.');
  }

  const appData = snap.data();
  await reqRef.update({
    status: 'rejected',
    reviewed_by: request.auth.uid,
    reviewed_at: FieldValue.serverTimestamp(),
  });

  if (appData.user_id) {
    await db.collection('users').doc(appData.user_id).set(
      { status: 'rejected', is_active: false, updated_at: FieldValue.serverTimestamp() },
      { merge: true }
    );
  }

  await db.collection('activity_logs').add({
    actor_id: request.auth.uid,
    actor_name: request.auth.token.name || request.auth.token.email || 'Admin',
    actor_role: request.auth.token.role || 'Admin',
    action: 'REJECTED_APPLICATION',
    target_type: 'join_requests',
    target_id: requestId,
    details: `Rejected application from ${appData.full_name}`,
    created_at: FieldValue.serverTimestamp(),
  });

  return { success: true };
});

/**
 * Grants Founder, Co-Founder, or CEO Custom Claims (callable ONLY by an existing admin).
 */
export const grantAdminRole = onCall(async (request) => {
  assertAdmin(request);
  const { targetUid, role } = request.data || {};
  if (!targetUid || !EQUAL_ADMIN_ROLES.includes(role)) {
    throw new HttpsError('invalid-argument', 'Valid targetUid and role (Founder, Co-Founder, CEO) required.');
  }

  await getAuth().setCustomUserClaims(targetUid, { isAdmin: true, role });
  await getFirestore().collection('users').doc(targetUid).set(
    { role, designation: role, status: 'approved', is_active: true },
    { merge: true }
  );

  return { success: true, targetUid, role };
});
