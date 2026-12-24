import test from 'node:test';
import assert from 'node:assert/strict';
import app from '../src/app.js';
import { requireAdmin, requireApprovedMember, EQUAL_ADMIN_ROLES } from '../src/middleware/auth.js';
import { registerSchema } from '../src/controllers/authController.js';
import { approveSchema } from '../src/controllers/adminController.js';

test('Health endpoint returns 200 OK', async () => {
  const server = app.listen(0);
  const { port } = server.address();
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.success, true);
    assert.equal(body.service, 'biopulse-backend');
  } finally {
    server.close();
  }
});

test('Unknown API route returns 404 JSON', async () => {
  const server = app.listen(0);
  const { port } = server.address();
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/does-not-exist`);
    assert.equal(res.status, 404);
    const body = await res.json();
    assert.equal(body.success, false);
  } finally {
    server.close();
  }
});

test('Protected admin route rejects unauthenticated requests (401 or 503 when unconfigured)', async () => {
  const server = app.listen(0);
  const { port } = server.address();
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/admin/stats`);
    assert.ok(res.status === 401 || res.status === 503);
  } finally {
    server.close();
  }
});

test('EQUAL_ADMIN_ROLES contains exactly Founder, Co-Founder, CEO', () => {
  assert.deepEqual(EQUAL_ADMIN_ROLES, ['Founder', 'Co-Founder', 'CEO']);
});

test('requireAdmin allows Founder, Co-Founder, CEO equally and blocks normal members', () => {
  for (const role of ['Founder', 'Co-Founder', 'CEO']) {
    let passed = false;
    requireAdmin({ auth: { isAdmin: true, adminRole: { role } } }, {}, (err) => {
      if (!err) passed = true;
    });
    assert.equal(passed, true, `${role} should pass requireAdmin`);
  }

  let blockedErr = null;
  requireAdmin({ auth: { isAdmin: false, profile: { role: 'Member' } } }, {}, (err) => {
    blockedErr = err;
  });
  assert.equal(blockedErr.statusCode, 403);
});

test('requireApprovedMember blocks pending and rejected members, allows approved members', () => {
  let pendingErr = null;
  requireApprovedMember({ auth: { isAdmin: false, profile: { status: 'pending', is_active: true } } }, {}, (err) => {
    pendingErr = err;
  });
  assert.equal(pendingErr.statusCode, 403);

  let rejectedErr = null;
  requireApprovedMember({ auth: { isAdmin: false, profile: { status: 'rejected', is_active: true } } }, {}, (err) => {
    rejectedErr = err;
  });
  assert.equal(rejectedErr.statusCode, 403);

  let approvedPassed = false;
  requireApprovedMember({ auth: { isAdmin: false, profile: { status: 'approved', is_active: true } } }, {}, (err) => {
    if (!err) approvedPassed = true;
  });
  assert.equal(approvedPassed, true);
});

test('Zod registerSchema validates collegeName and yearOfStudy', () => {
  assert.throws(() =>
    registerSchema.parse({
      fullName: 'Maya',
      email: 'maya@example.com',
      phone: '1234567',
      department: 'AI',
      introduction: 'Passionate biomedical AI engineer.',
    })
  );

  const valid = registerSchema.parse({
    fullName: 'Maya Lin',
    email: 'maya@example.com',
    phone: '+1 555 234 5678',
    department: 'Biomedical Engineering',
    collegeName: 'MIT BioTech',
    yearOfStudy: '3rd Year',
    introduction: 'Passionate biomedical AI engineer building diagnostics.',
  });
  assert.equal(valid.collegeName, 'MIT BioTech');
  assert.equal(approveSchema.parse({ designation: 'AI Lead' }).designation, 'AI Lead');
});
