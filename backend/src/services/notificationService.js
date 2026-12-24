import { supabaseAdmin } from '../config/supabase.js';

export async function createNotification({ recipientId = null, title, message, type = 'info', createdBy = null }) {
  if (!supabaseAdmin) return null;
  const { data, error } = await supabaseAdmin
    .from('notifications')
    .insert({
      recipient_id: recipientId,
      title,
      message,
      type,
      created_by: createdBy,
    })
    .select()
    .single();

  if (error) {
    console.warn('Failed to create notification:', error.message);
    return null;
  }
  return data;
}
