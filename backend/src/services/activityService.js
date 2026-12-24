import { supabaseAdmin } from '../config/supabase.js';

export async function logActivity({ actorId, actorName, actorRole, action, targetType, targetId, details }) {
  if (!supabaseAdmin) return;
  try {
    await supabaseAdmin.from('activity_logs').insert({
      actor_id: actorId || null,
      actor_name: actorName || 'System',
      actor_role: actorRole || 'Admin',
      action,
      target_type: targetType,
      target_id: targetId ? String(targetId) : null,
      details: details || null,
    });
  } catch (err) {
    console.warn('Failed to write activity log:', err.message);
  }
}
