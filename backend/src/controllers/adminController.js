import { z } from 'zod';
import { supabaseAdmin } from '../config/supabase.js';
import { HttpError, asyncHandler } from '../utils/httpError.js';
import { logActivity } from '../services/activityService.js';
import { createNotification } from '../services/notificationService.js';

export const approveSchema = z.object({
  designation: z.string().trim().min(2).max(120),
});

export const updateMemberSchema = z.object({
  full_name: z.string().trim().min(2).max(120).optional(),
  designation: z.string().trim().min(2).max(120).optional(),
  department: z.string().trim().min(2).max(80).optional(),
  college_name: z.string().trim().max(160).optional(),
  year_of_study: z.string().trim().max(40).optional(),
  phone: z.string().trim().max(30).optional(),
  bio: z.string().trim().max(2000).optional(),
  is_active: z.boolean().optional(),
});

/**
 * GET /api/admin/stats
 * Returns dashboard statistics (equal access for Founder, Co-Founder, CEO).
 */
export const getAdminStats = asyncHandler(async (_req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }

  const [
    { count: totalMembers },
    { count: approvedMembers },
    { count: pendingApps },
    { count: rejectedApps },
    { count: totalProjects },
    { count: totalDocuments },
  ] = await Promise.all([
    supabaseAdmin.from('profiles').select('*', { count: 'exact', head: true }),
    supabaseAdmin
      .from('profiles')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'approved')
      .eq('is_active', true),
    supabaseAdmin
      .from('member_applications')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'pending'),
    supabaseAdmin
      .from('member_applications')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'rejected'),
    supabaseAdmin.from('projects').select('*', { count: 'exact', head: true }),
    supabaseAdmin.from('project_documents').select('*', { count: 'exact', head: true }),
  ]);

  res.status(200).json({
    success: true,
    data: {
      totalMembers: totalMembers || 0,
      approvedMembers: approvedMembers || 0,
      pendingApplications: pendingApps || 0,
      rejectedApplications: rejectedApps || 0,
      totalProjects: totalProjects || 0,
      totalDocuments: totalDocuments || 0,
    },
  });
});

/**
 * GET /api/admin/applications
 */
export const listApplications = asyncHandler(async (req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }

  const statusFilter = req.query.status;
  let query = supabaseAdmin
    .from('member_applications')
    .select('*')
    .order('created_at', { ascending: false });

  if (statusFilter && ['pending', 'approved', 'rejected'].includes(String(statusFilter))) {
    query = query.eq('status', String(statusFilter));
  }

  const { data, error } = await query;
  if (error) throw new HttpError(400, error.message);

  // Attach signed URLs for private profile photos
  const enriched = await Promise.all(
    (data || []).map(async (app) => {
      let signedPhotoUrl = null;
      if (app.photo_path) {
        const { data: signed } = await supabaseAdmin.storage
          .from('profile-photos')
          .createSignedUrl(app.photo_path, 3600);
        signedPhotoUrl = signed?.signedUrl || null;
      }
      return { ...app, signedPhotoUrl };
    })
  );

  res.status(200).json({ success: true, data: enriched });
});

/**
 * POST /api/admin/applications/:id/approve
 * Approves a pending application, generates BP-YYYY-0001, creates profile, and logs activity.
 */
export const approveApplication = asyncHandler(async (req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }

  const { id } = req.params;
  const { designation } = approveSchema.parse(req.body);
  const admin = req.auth.adminRole;

  const { data: app, error: fetchErr } = await supabaseAdmin
    .from('member_applications')
    .select('*')
    .eq('id', id)
    .single();

  if (fetchErr || !app) {
    throw new HttpError(404, 'Member application not found.');
  }
  if (app.status === 'approved') {
    throw new HttpError(409, 'Application has already been approved.');
  }

  // Promote private photo to public-media for team directory & ID card
  let publicPhotoUrl = null;
  if (app.photo_path) {
    const { data: blob, error: dlErr } = await supabaseAdmin.storage
      .from('profile-photos')
      .download(app.photo_path);

    if (!dlErr && blob) {
      const ext = app.photo_path.split('.').pop() || 'jpg';
      const pubPath = `members/${Date.now()}-${crypto.randomUUID()}.${ext}`;
      const arrayBuf = await blob.arrayBuffer();
      const { error: upErr } = await supabaseAdmin.storage
        .from('public-media')
        .upload(pubPath, Buffer.from(arrayBuf), { contentType: blob.type || 'image/jpeg' });
      if (!upErr) {
        const { data: pub } = supabaseAdmin.storage.from('public-media').getPublicUrl(pubPath);
        publicPhotoUrl = pub.publicUrl;
      }
    }
  }

  const { error: updErr } = await supabaseAdmin
    .from('member_applications')
    .update({
      status: 'approved',
      designation,
      reviewed_by: req.auth.user.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', id);

  if (updErr) throw new HttpError(400, updErr.message);

  const { data: profile, error: profErr } = await supabaseAdmin
    .from('profiles')
    .insert({
      user_id: app.user_id,
      full_name: app.full_name,
      email: app.email,
      phone: app.phone,
      department: app.department,
      college_name: app.college_name,
      year_of_study: app.year_of_study,
      designation,
      role: ['Founder', 'Co-Founder', 'CEO'].includes(designation) ? designation : 'Member',
      bio: app.introduction,
      photo_url: publicPhotoUrl,
      status: 'approved',
      is_active: true,
    })
    .select()
    .single();

  if (profErr) throw new HttpError(400, profErr.message);

  await Promise.all([
    logActivity({
      actorId: req.auth.user.id,
      actorName: admin.full_name,
      actorRole: admin.role,
      action: 'APPROVED_MEMBER',
      targetType: 'profile',
      targetId: profile.id,
      details: `Approved ${profile.full_name} (${profile.member_code}) as ${designation}`,
    }),
    createNotification({
      recipientId: app.user_id || null,
      title: 'Membership Approved!',
      message: `Welcome to BioPulse, ${app.full_name}! Your Member ID is ${profile.member_code} (${designation}).`,
      type: 'success',
      createdBy: req.auth.user.id,
    }),
  ]);

  res.status(200).json({ success: true, data: profile });
});

/**
 * POST /api/admin/applications/:id/reject
 */
export const rejectApplication = asyncHandler(async (req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }

  const { id } = req.params;
  const admin = req.auth.adminRole;

  const { data: app, error: fetchErr } = await supabaseAdmin
    .from('member_applications')
    .select('*')
    .eq('id', id)
    .single();

  if (fetchErr || !app) {
    throw new HttpError(404, 'Member application not found.');
  }

  const { error: updErr } = await supabaseAdmin
    .from('member_applications')
    .update({
      status: 'rejected',
      reviewed_by: req.auth.user.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', id);

  if (updErr) throw new HttpError(400, updErr.message);

  await Promise.all([
    logActivity({
      actorId: req.auth.user.id,
      actorName: admin.full_name,
      actorRole: admin.role,
      action: 'REJECTED_APPLICATION',
      targetType: 'member_application',
      targetId: id,
      details: `Rejected application from ${app.full_name}`,
    }),
    createNotification({
      recipientId: app.user_id || null,
      title: 'Application Update',
      message: `Hello ${app.full_name}, your BioPulse application was not approved at this time.`,
      type: 'warning',
      createdBy: req.auth.user.id,
    }),
  ]);

  res.status(200).json({ success: true, message: 'Application rejected.' });
});

/**
 * GET /api/admin/members?q=...
 */
export const listAllMembers = asyncHandler(async (req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }

  const q = String(req.query.q || '').trim().toLowerCase();
  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw new HttpError(400, error.message);

  const filtered = q
    ? (data || []).filter(
        (m) =>
          m.full_name.toLowerCase().includes(q) ||
          m.member_code.toLowerCase().includes(q) ||
          m.department.toLowerCase().includes(q) ||
          m.designation.toLowerCase().includes(q) ||
          (m.college_name || '').toLowerCase().includes(q)
      )
    : data || [];

  res.status(200).json({ success: true, data: filtered });
});

/**
 * PATCH /api/admin/members/:id
 */
export const updateMember = asyncHandler(async (req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }

  const { id } = req.params;
  const payload = updateMemberSchema.parse(req.body);
  const admin = req.auth.adminRole;

  const { data, error } = await supabaseAdmin
    .from('profiles')
    .update(payload)
    .eq('id', id)
    .select()
    .single();

  if (error) throw new HttpError(400, error.message);

  await logActivity({
    actorId: req.auth.user.id,
    actorName: admin.full_name,
    actorRole: admin.role,
    action: 'UPDATED_MEMBER',
    targetType: 'profile',
    targetId: id,
    details: `Updated member profile ${data.full_name}`,
  });

  res.status(200).json({ success: true, data });
});

/**
 * GET /api/admin/activity-logs
 */
export const getActivityLogs = asyncHandler(async (_req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }

  const { data, error } = await supabaseAdmin
    .from('activity_logs')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);

  if (error) throw new HttpError(400, error.message);
  res.status(200).json({ success: true, data: data || [] });
});
