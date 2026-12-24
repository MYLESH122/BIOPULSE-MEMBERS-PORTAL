import { z } from 'zod';
import { supabaseAdmin } from '../config/supabase.js';
import { HttpError, asyncHandler } from '../utils/httpError.js';

export const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  phone: z.string().trim().min(6).max(30),
  department: z.string().trim().min(2).max(80),
  collegeName: z.string().trim().min(2).max(160),
  yearOfStudy: z.string().trim().min(1).max(40),
  introduction: z.string().trim().min(15).max(2000),
  password: z.string().min(6).max(128).optional(),
  userId: z.string().uuid().optional(),
  photoPath: z.string().optional().nullable(),
});

/**
 * GET /api/auth/me
 * Returns current authenticated user's true DB role & approval status.
 */
export const getMe = asyncHandler(async (req, res) => {
  const { user, isAdmin, adminRole, profile } = req.auth;

  let applicationStatus = null;
  if (!isAdmin && !profile && supabaseAdmin) {
    const { data: appRow } = await supabaseAdmin
      .from('member_applications')
      .select('id, status, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    applicationStatus = appRow?.status || null;
  }

  res.status(200).json({
    success: true,
    data: {
      user: {
        id: user.id,
        email: user.email,
        emailConfirmed: Boolean(user.email_confirmed_at),
      },
      isAdmin,
      adminRole,
      profile,
      applicationStatus,
    },
  });
});

/**
 * POST /api/auth/register
 * Stores a pending member application (and optionally uploads photo).
 * Never grants admin or approved member status.
 */
export const registerApplicant = asyncHandler(async (req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }

  const parsed = registerSchema.parse(req.body);
  let userId = parsed.userId || null;

  // If password provided without an existing userId, create auth user (with email verification)
  if (!userId && parsed.password) {
    const { data: createdUser, error: authErr } = await supabaseAdmin.auth.admin.createUser({
      email: parsed.email,
      password: parsed.password,
      email_confirm: false,
      user_metadata: {
        full_name: parsed.fullName,
      },
    });
    if (authErr && !authErr.message.toLowerCase().includes('already')) {
      throw new HttpError(400, authErr.message);
    }
    userId = createdUser?.user?.id || null;
  }

  let photoPath = parsed.photoPath || null;
  if (req.file) {
    const ext = (req.file.originalname.split('.').pop() || 'jpg').toLowerCase();
    const storagePath = `applicants/${Date.now()}-${crypto.randomUUID()}.${ext}`;
    const { error: uploadErr } = await supabaseAdmin.storage
      .from('profile-photos')
      .upload(storagePath, req.file.buffer, {
        contentType: req.file.mimetype,
        upsert: false,
      });

    if (uploadErr) {
      throw new HttpError(400, `Photo upload failed: ${uploadErr.message}`);
    }
    photoPath = storagePath;
  }

  const { data: application, error: insErr } = await supabaseAdmin
    .from('member_applications')
    .insert({
      user_id: userId,
      full_name: parsed.fullName,
      email: parsed.email,
      phone: parsed.phone,
      department: parsed.department,
      college_name: parsed.collegeName,
      year_of_study: parsed.yearOfStudy,
      introduction: parsed.introduction,
      photo_path: photoPath,
      status: 'pending',
    })
    .select()
    .single();

  if (insErr) {
    throw new HttpError(400, insErr.message);
  }

  res.status(201).json({
    success: true,
    message: 'Application submitted and is pending administrator approval.',
    data: {
      id: application.id,
      status: application.status,
    },
  });
});
