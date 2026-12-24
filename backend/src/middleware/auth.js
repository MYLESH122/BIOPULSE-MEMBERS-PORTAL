import { supabaseAdmin } from '../config/supabase.js';
import { HttpError } from '../utils/httpError.js';

export const EQUAL_ADMIN_ROLES = ['Founder', 'Co-Founder', 'CEO'];

/**
 * Verifies Supabase JWT from Authorization header and resolves database role/profile.
 * Never trusts frontend-supplied role claims.
 */
export async function requireAuth(req, _res, next) {
  try {
    if (!supabaseAdmin) {
      throw new HttpError(
        503,
        'Backend Supabase credentials are not configured. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.'
      );
    }

    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      throw new HttpError(401, 'Missing Bearer authentication token.');
    }

    const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
    if (userErr || !userData?.user) {
      throw new HttpError(401, 'Invalid or expired authentication token.');
    }

    const user = userData.user;

    const [{ data: adminRow }, { data: profileRow }] = await Promise.all([
      supabaseAdmin.from('admin_roles').select('*').eq('user_id', user.id).maybeSingle(),
      supabaseAdmin.from('profiles').select('*').eq('user_id', user.id).maybeSingle(),
    ]);

    const isAdmin = Boolean(adminRow && EQUAL_ADMIN_ROLES.includes(adminRow.role));

    req.auth = {
      user,
      isAdmin,
      adminRole: adminRow || null,
      profile: profileRow || null,
    };

    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Restricts route to Founder, Co-Founder, or CEO (all 3 have equal permissions).
 */
export function requireAdmin(req, _res, next) {
  if (!req.auth?.isAdmin) {
    return next(
      new HttpError(403, 'Forbidden: Founder, Co-Founder, or CEO privileges required.')
    );
  }
  return next();
}

/**
 * Restricts route to approved active members or administrators.
 * Pending and rejected applicants are strictly blocked.
 */
export function requireApprovedMember(req, _res, next) {
  if (req.auth?.isAdmin) {
    return next();
  }
  const profile = req.auth?.profile;
  if (!profile) {
    return next(
      new HttpError(403, 'Access denied: Your application is pending review or not approved.')
    );
  }
  if (profile.status === 'rejected') {
    return next(new HttpError(403, 'Access denied: Your application was rejected.'));
  }
  if (profile.status !== 'approved' || !profile.is_active) {
    return next(new HttpError(403, 'Access denied: Membership is not active.'));
  }
  return next();
}
