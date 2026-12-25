import { initializeApp, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Server-side script to initialize BioPulse's 3 equal administrators:
 * Founder, Co-Founder, and CEO.
 *
 * Usage:
 *   1. Download your Firebase Service Account JSON from Firebase Console ->
 *      Project Settings -> Service Accounts -> Generate new private key.
 *   2. Save it as `functions/serviceAccountKey.json` (NEVER commit this file!).
 *   3. Run: `cd functions && npm install && npm run init-admins`
 */

const keyPath = path.resolve(process.cwd(), 'serviceAccountKey.json');
if (!fs.existsSync(keyPath)) {
  console.error('Missing functions/serviceAccountKey.json. Download it from Firebase Console -> Service Accounts.');
  process.exit(1);
}

const serviceAccount = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
initializeApp({ credential: cert(serviceAccount) });

const ADMINS = [
  {
    role: 'Founder',
    email: process.env.FOUNDER_EMAIL || 'founder@biopulse.tech',
    fullName: process.env.FOUNDER_NAME || 'Sankaralingam MB',
    password: process.env.FOUNDER_PASSWORD || 'BioPulse@2026!',
  },
  {
    role: 'Co-Founder',
    email: process.env.COFOUNDER_EMAIL || 'cofounder@biopulse.tech',
    fullName: process.env.COFOUNDER_NAME || 'Sharan M',
    password: process.env.COFOUNDER_PASSWORD || 'BioPulse@2026!',
  },
  {
    role: 'CEO',
    email: process.env.CEO_EMAIL || 'ceo@biopulse.tech',
    fullName: process.env.CEO_NAME || 'Mylesh S',
    password: process.env.CEO_PASSWORD || 'BioPulse@2026!',
  },
];

async function run() {
  const auth = getAuth();
  const db = getFirestore();

  for (let i = 0; i < ADMINS.length; i++) {
    const admin = ADMINS[i];
    let userRecord;
    try {
      userRecord = await auth.getUserByEmail(admin.email);
      console.log(`Found existing user for ${admin.role}: ${admin.email}`);
    } catch {
      userRecord = await auth.createUser({
        email: admin.email,
        password: admin.password,
        displayName: admin.fullName,
        emailVerified: true,
      });
      console.log(`Created Auth user for ${admin.role}: ${admin.email}`);
    }

    await auth.setCustomUserClaims(userRecord.uid, {
      isAdmin: true,
      role: admin.role,
    });

    await db.collection('users').doc(userRecord.uid).set(
      {
        uid: userRecord.uid,
        member_code: `BP-2026-000${i + 1}`,
        full_name: admin.fullName,
        email: admin.email,
        department: 'Operations & Strategy',
        designation: admin.role,
        role: admin.role,
        status: 'approved',
        is_active: true,
        joining_date: new Date().toISOString().slice(0, 10),
        updated_at: FieldValue.serverTimestamp(),
        created_at: FieldValue.serverTimestamp(),
      },
      { merge: true }
    );

    console.log(`✓ Custom Claims { isAdmin: true, role: '${admin.role}' } set for ${admin.fullName}`);
  }

  console.log('All 3 equal administrators initialized successfully!');
}

run().catch((err) => {
  console.error('initAdmins failed:', err);
  process.exit(1);
});
