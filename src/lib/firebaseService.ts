import {
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
  Timestamp,
} from 'firebase/firestore';
import {
  ref,
  uploadBytes,
  getDownloadURL,
  deleteObject,
} from 'firebase/storage';
import { httpsCallable } from 'firebase/functions';
import { db, storage, functions } from './firebase-config';
import type { Member, JoinRequest } from '../types/database';

export function toIsoString(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    return new Date((val as { seconds: number }).seconds * 1000).toISOString();
  }
  return new Date().toISOString();
}

export async function uploadFileToStorage(path: string, file: File | Blob): Promise<string> {
  if (!storage) throw new Error('Firebase Storage is not configured.');
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, file);
  return getDownloadURL(storageRef);
}

export async function deleteStoragePath(path: string): Promise<void> {
  if (!storage || !path) return;
  try {
    await deleteObject(ref(storage, path));
  } catch {
    // Ignore missing file errors
  }
}

export async function getStorageDownloadUrl(pathOrUrl: string): Promise<string> {
  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) {
    return pathOrUrl;
  }
  if (!storage) throw new Error('Firebase Storage is not configured.');
  return getDownloadURL(ref(storage, pathOrUrl));
}

export function mapUserDocToMember(id: string, data: Record<string, unknown>): Member {
  return {
    id,
    member_code: String(data.member_code || 'BP-2026-0000'),
    name: String(data.full_name || data.name || ''),
    designation: String(data.designation || 'Member'),
    department: String(data.department || ''),
    college_name: data.college_name ? String(data.college_name) : null,
    year_of_study: data.year_of_study ? String(data.year_of_study) : null,
    qualification: data.qualification ? String(data.qualification) : null,
    skills: data.skills ? String(data.skills) : null,
    interests: data.interests ? String(data.interests) : null,
    photo_url: data.photo_url ? String(data.photo_url) : null,
    bio: data.bio ? String(data.bio) : null,
    join_request_id: data.join_request_id ? String(data.join_request_id) : null,
    is_active: data.is_active !== false,
    created_at: toIsoString(data.created_at),
    updated_at: toIsoString(data.updated_at),
  };
}

export function mapJoinRequestDoc(id: string, data: Record<string, unknown>): JoinRequest {
  const rawStatus = String(data.status || 'pending');
  const status: JoinRequest['status'] =
    rawStatus === 'approved' || rawStatus === 'accepted'
      ? 'accepted'
      : rawStatus === 'rejected'
        ? 'rejected'
        : 'pending';

  return {
    id,
    user_id: data.user_id ? String(data.user_id) : null,
    name: String(data.full_name || data.name || ''),
    email: String(data.email || ''),
    phone: String(data.phone || ''),
    department: String(data.department || ''),
    college_name: data.college_name ? String(data.college_name) : undefined,
    year_of_study: data.year_of_study ? String(data.year_of_study) : undefined,
    qualification: data.qualification ? String(data.qualification) : undefined,
    skills: data.skills ? String(data.skills) : undefined,
    interests: data.interests ? String(data.interests) : undefined,
    photo_path: data.photo_url ? String(data.photo_url) : data.photo_path ? String(data.photo_path) : null,
    introduction: String(data.introduction || ''),
    status,
    designation: data.designation ? String(data.designation) : null,
    reviewed_by: data.reviewed_by ? String(data.reviewed_by) : null,
    reviewed_at: data.reviewed_at ? toIsoString(data.reviewed_at) : null,
    created_at: toIsoString(data.created_at),
  };
}

export async function approveJoinRequestFirebase(
  requestId: string,
  designation: string,
  publicPhotoUrl: string | null
): Promise<Member> {
  if (!functions) throw new Error('Firebase Functions not configured.');
  const fn = httpsCallable<
    { requestId: string; designation: string; publicPhotoUrl: string | null },
    { success: boolean; member: Record<string, unknown> }
  >(functions, 'approveJoinRequest');

  const res = await fn({ requestId, designation, publicPhotoUrl });
  const m = res.data.member;
  return mapUserDocToMember(String(m.uid || requestId), m);
}

export async function rejectJoinRequestFirebase(requestId: string): Promise<void> {
  if (!functions) throw new Error('Firebase Functions not configured.');
  const fn = httpsCallable<{ requestId: string }, { success: boolean }>(
    functions,
    'rejectJoinRequest'
  );
  await fn({ requestId });
}

export {
  db,
  storage,
  collection,
  doc,
  getDoc,
  getDocs,
  addDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit,
  serverTimestamp,
};
