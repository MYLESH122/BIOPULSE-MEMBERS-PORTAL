import { supabaseAdmin } from '../config/supabase.js';
import { HttpError, asyncHandler } from '../utils/httpError.js';

/**
 * GET /api/members/public
 * Public team directory (only approved active profiles, NO private email/phone).
 */
export const getPublicTeam = asyncHandler(async (_req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }

  const { data, error } = await supabaseAdmin
    .from('profiles')
    .select(
      'id, member_code, full_name, designation, department, college_name, year_of_study, photo_url, bio, joining_date'
    )
    .eq('status', 'approved')
    .eq('is_active', true)
    .order('created_at', { ascending: true });

  if (error) throw new HttpError(400, error.message);

  res.status(200).json({ success: true, data: data || [] });
});

/**
 * GET /api/members/dashboard
 * Private dashboard data for approved members & admins.
 */
export const getMemberDashboard = asyncHandler(async (req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }

  const { user, isAdmin, adminRole, profile } = req.auth;

  const [
    { data: team },
    { data: projects },
    { data: notifications },
    { data: activities },
  ] = await Promise.all([
    supabaseAdmin
      .from('profiles')
      .select('id, member_code, full_name, designation, department, college_name, photo_url')
      .eq('status', 'approved')
      .eq('is_active', true)
      .order('created_at', { ascending: true }),
    supabaseAdmin.from('projects').select('*').order('created_at', { ascending: false }),
    supabaseAdmin
      .from('notifications')
      .select('*')
      .or(`recipient_id.is.null,recipient_id.eq.${user.id}`)
      .order('created_at', { ascending: false })
      .limit(20),
    supabaseAdmin
      .from('activity_logs')
      .select('id, actor_name, actor_role, action, target_type, details, created_at')
      .order('created_at', { ascending: false })
      .limit(10),
  ]);

  res.status(200).json({
    success: true,
    data: {
      isAdmin,
      adminRole,
      profile,
      team: team || [],
      projects: projects || [],
      notifications: notifications || [],
      recentActivities: activities || [],
    },
  });
});
