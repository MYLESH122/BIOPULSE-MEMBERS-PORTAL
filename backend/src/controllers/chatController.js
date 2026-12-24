import { z } from 'zod';
import { supabaseAdmin } from '../config/supabase.js';
import { HttpError, asyncHandler } from '../utils/httpError.js';

export const chatMessageSchema = z.object({
  channel_id: z.string().trim().min(1).max(120).default('general'),
  content: z.string().trim().min(1).max(2000),
});

export const listChatMessages = asyncHandler(async (req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }

  const channelId = String(req.query.channelId || 'general');
  const { data, error } = await supabaseAdmin
    .from('chat_messages')
    .select('*')
    .eq('channel_id', channelId)
    .order('created_at', { ascending: true })
    .limit(200);

  if (error) throw new HttpError(400, error.message);
  res.status(200).json({ success: true, data: data || [] });
});

export const postChatMessage = asyncHandler(async (req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }

  const parsed = chatMessageSchema.parse(req.body);
  const { user, isAdmin, adminRole, profile } = req.auth;

  const senderName = isAdmin ? adminRole.full_name : profile.full_name;
  const senderRole = isAdmin ? adminRole.role : profile.designation;

  const { data, error } = await supabaseAdmin
    .from('chat_messages')
    .insert({
      channel_id: parsed.channel_id,
      sender_id: user.id,
      sender_name: senderName,
      sender_role: senderRole,
      content: parsed.content,
    })
    .select()
    .single();

  if (error) throw new HttpError(400, error.message);
  res.status(201).json({ success: true, data });
});

export const clearChatChannel = asyncHandler(async (req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }

  const channelId = String(req.query.channelId || 'general');
  const { error } = await supabaseAdmin
    .from('chat_messages')
    .delete()
    .eq('channel_id', channelId);

  if (error) throw new HttpError(400, error.message);
  res.status(200).json({ success: true, message: 'Chat cleared.' });
});
