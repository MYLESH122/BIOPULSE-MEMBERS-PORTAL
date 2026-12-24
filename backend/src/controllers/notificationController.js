import { z } from 'zod';
import { supabaseAdmin } from '../config/supabase.js';
import { HttpError, asyncHandler } from '../utils/httpError.js';
import { createNotification } from '../services/notificationService.js';

export const createNotificationSchema = z.object({
  recipient_id: z.string().uuid().optional().nullable(),
  title: z.string().trim().min(2).max(160),
  message: z.string().trim().min(2).max(1000),
  type: z.enum(['info', 'success', 'warning', 'project', 'announcement']).default('announcement'),
});

export const listNotifications = asyncHandler(async (req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }

  const { user, isAdmin } = req.auth;
  let query = supabaseAdmin
    .from('notifications')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(50);

  if (!isAdmin) {
    query = query.or(`recipient_id.is.null,recipient_id.eq.${user.id}`);
  }

  const { data, error } = await query;
  if (error) throw new HttpError(400, error.message);

  res.status(200).json({ success: true, data: data || [] });
});

export const sendNotification = asyncHandler(async (req, res) => {
  const parsed = createNotificationSchema.parse(req.body);
  const created = await createNotification({
    recipientId: parsed.recipient_id || null,
    title: parsed.title,
    message: parsed.message,
    type: parsed.type,
    createdBy: req.auth.user.id,
  });

  if (!created) {
    throw new HttpError(400, 'Failed to create notification.');
  }
  res.status(201).json({ success: true, data: created });
});

export const markNotificationRead = asyncHandler(async (req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }

  const { id } = req.params;
  const { error } = await supabaseAdmin
    .from('notifications')
    .update({ is_read: true })
    .eq('id', id);

  if (error) throw new HttpError(400, error.message);
  res.status(200).json({ success: true });
});
