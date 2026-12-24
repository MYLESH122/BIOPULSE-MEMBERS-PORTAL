import { z } from 'zod';
import { supabaseAdmin } from '../config/supabase.js';
import { HttpError, asyncHandler } from '../utils/httpError.js';
import { logActivity } from '../services/activityService.js';
import { createNotification } from '../services/notificationService.js';

export const projectSchema = z.object({
  title: z.string().trim().min(2).max(160),
  slug: z.string().trim().optional(),
  tagline: z.string().trim().max(200).optional().nullable(),
  description: z.string().trim().min(5).max(5000),
  category: z.string().trim().min(2).max(80).default('Biomedical AI'),
  status: z.string().trim().min(2).max(40).default('Active'),
  start_date: z.string().optional().nullable(),
  completion_date: z.string().optional().nullable(),
  project_team: z.string().optional().nullable(),
  highlights: z.array(z.string()).optional(),
  is_featured: z.boolean().optional(),
  image_url: z.string().optional().nullable(),
});

export const listProjects = asyncHandler(async (_req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }

  const { data, error } = await supabaseAdmin
    .from('projects')
    .select('*')
    .order('created_at', { ascending: true });

  if (error) throw new HttpError(400, error.message);
  res.status(200).json({ success: true, data: data || [] });
});

export const createProject = asyncHandler(async (req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }

  const parsed = projectSchema.parse(req.body);
  const admin = req.auth.adminRole;
  const slug =
    parsed.slug ||
    parsed.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

  const { data, error } = await supabaseAdmin
    .from('projects')
    .insert({
      ...parsed,
      slug,
      created_by: req.auth.user.id,
    })
    .select()
    .single();

  if (error) throw new HttpError(400, error.message);

  await Promise.all([
    logActivity({
      actorId: req.auth.user.id,
      actorName: admin.full_name,
      actorRole: admin.role,
      action: 'CREATED_PROJECT',
      targetType: 'project',
      targetId: data.id,
      details: `Created project ${data.title}`,
    }),
    createNotification({
      recipientId: null,
      title: `New Project: ${data.title}`,
      message: `${data.title} (${data.category}) has been added to BioPulse.`,
      type: 'project',
      createdBy: req.auth.user.id,
    }),
  ]);

  res.status(201).json({ success: true, data });
});

export const updateProject = asyncHandler(async (req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }

  const { id } = req.params;
  const parsed = projectSchema.partial().parse(req.body);
  const admin = req.auth.adminRole;

  const { data, error } = await supabaseAdmin
    .from('projects')
    .update(parsed)
    .eq('id', id)
    .select()
    .single();

  if (error) throw new HttpError(400, error.message);

  await logActivity({
    actorId: req.auth.user.id,
    actorName: admin.full_name,
    actorRole: admin.role,
    action: 'UPDATED_PROJECT',
    targetType: 'project',
    targetId: id,
    details: `Updated project ${data.title}`,
  });

  res.status(200).json({ success: true, data });
});

export const deleteProject = asyncHandler(async (req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }

  const { id } = req.params;
  const admin = req.auth.adminRole;

  const { error } = await supabaseAdmin.from('projects').delete().eq('id', id);
  if (error) throw new HttpError(400, error.message);

  await logActivity({
    actorId: req.auth.user.id,
    actorName: admin.full_name,
    actorRole: admin.role,
    action: 'DELETED_PROJECT',
    targetType: 'project',
    targetId: id,
    details: `Deleted project ${id}`,
  });

  res.status(200).json({ success: true, message: 'Project deleted.' });
});

export const listProjectDocuments = asyncHandler(async (req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }

  const projectId = req.query.projectId;
  let query = supabaseAdmin
    .from('project_documents')
    .select('*')
    .order('created_at', { ascending: false });

  if (projectId) query = query.eq('project_id', String(projectId));

  const { data, error } = await query;
  if (error) throw new HttpError(400, error.message);

  res.status(200).json({ success: true, data: data || [] });
});

export const uploadProjectDocument = asyncHandler(async (req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }
  if (!req.file) {
    throw new HttpError(400, 'No document file uploaded.');
  }

  const admin = req.auth.adminRole;
  const title = String(req.body.title || req.file.originalname).trim();
  const category = String(req.body.category || 'Project Document').trim();
  const description = req.body.description ? String(req.body.description).trim() : null;
  const projectId = req.body.projectId || null;

  const cleanName = req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
  const filePath = `docs/${Date.now()}-${cleanName}`;

  const { error: upErr } = await supabaseAdmin.storage
    .from('project-documents')
    .upload(filePath, req.file.buffer, {
      contentType: req.file.mimetype,
      upsert: false,
    });

  if (upErr) throw new HttpError(400, `Upload failed: ${upErr.message}`);

  const { data, error: insErr } = await supabaseAdmin
    .from('project_documents')
    .insert({
      project_id: projectId,
      title,
      description,
      category,
      file_name: req.file.originalname,
      file_path: filePath,
      file_type: req.file.mimetype,
      file_size: req.file.size,
      uploaded_by: req.auth.user.id,
    })
    .select()
    .single();

  if (insErr) throw new HttpError(400, insErr.message);

  await Promise.all([
    logActivity({
      actorId: req.auth.user.id,
      actorName: admin.full_name,
      actorRole: admin.role,
      action: 'UPLOADED_DOCUMENT',
      targetType: 'project_document',
      targetId: data.id,
      details: `Uploaded ${req.file.originalname}`,
    }),
    createNotification({
      recipientId: null,
      title: `New Document: ${title}`,
      message: `${req.file.originalname} is now available for download.`,
      type: 'project',
      createdBy: req.auth.user.id,
    }),
  ]);

  res.status(201).json({ success: true, data });
});

export const getDocumentDownloadUrl = asyncHandler(async (req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }

  const { id } = req.params;
  const { data: doc, error: docErr } = await supabaseAdmin
    .from('project_documents')
    .select('*')
    .eq('id', id)
    .single();

  if (docErr || !doc) throw new HttpError(404, 'Document not found.');

  const { data: signed, error: signErr } = await supabaseAdmin.storage
    .from('project-documents')
    .createSignedUrl(doc.file_path, 300);

  if (signErr || !signed?.signedUrl) {
    throw new HttpError(400, signErr?.message || 'Failed to generate download URL.');
  }

  res.status(200).json({ success: true, data: { url: signed.signedUrl, fileName: doc.file_name } });
});

export const deleteProjectDocument = asyncHandler(async (req, res) => {
  if (!supabaseAdmin) {
    throw new HttpError(503, 'Supabase backend is not configured.');
  }

  const { id } = req.params;
  const admin = req.auth.adminRole;

  const { data: doc } = await supabaseAdmin
    .from('project_documents')
    .select('file_path, title')
    .eq('id', id)
    .single();

  if (doc?.file_path) {
    await supabaseAdmin.storage.from('project-documents').remove([doc.file_path]);
  }

  const { error } = await supabaseAdmin.from('project_documents').delete().eq('id', id);
  if (error) throw new HttpError(400, error.message);

  await logActivity({
    actorId: req.auth.user.id,
    actorName: admin.full_name,
    actorRole: admin.role,
    action: 'DELETED_DOCUMENT',
    targetType: 'project_document',
    targetId: id,
    details: `Deleted document ${doc?.title || id}`,
  });

  res.status(200).json({ success: true, message: 'Document deleted.' });
});
