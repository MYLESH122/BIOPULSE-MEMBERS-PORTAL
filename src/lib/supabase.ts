import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { JoinRequest, Member } from '../types/database';

export const supabaseUrl =
  (import.meta.env.VITE_SUPABASE_URL as string | undefined) || '';
export const supabaseAnonKey =
  (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || '';

export const isSupabaseConfigured = Boolean(
  supabaseUrl &&
    supabaseAnonKey &&
    supabaseUrl.startsWith('https://') &&
    !supabaseUrl.includes('YOUR_PROJECT_ID') &&
    !supabaseAnonKey.includes('YOUR_SUPABASE')
);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export function formatSupabaseError(err: unknown, fallback = 'Operation failed.'): string {
  if (!err || typeof err !== 'object') {
    return typeof err === 'string' && err ? err : fallback;
  }
  const code = 'code' in err ? String((err as { code?: unknown }).code || '') : '';
  const msg =
    err instanceof Error
      ? err.message
      : 'message' in err
        ? String((err as { message?: unknown }).message || '')
        : fallback;

  if (code === '42501' || msg.toLowerCase().includes('row-level security')) {
    return `[${code || 'rls'}] அனுமதி மறுக்கப்பட்டது / Permission denied by Supabase RLS policy.`;
  }
  if (msg.toLowerCase().includes('invalid login credentials')) {
    return `[auth] தவறான Email/Password அல்லது account இன்னும் create செய்யப்படவில்லை.`;
  }
  if (msg.toLowerCase().includes('email not confirmed')) {
    return `[auth] உங்கள் Email-ஐ முதலில் verify செய்யவும் (Check your inbox).`;
  }
  return code ? `[${code}] ${msg}` : msg || fallback;
}

export async function uploadFileToBucket(
  bucket: string,
  path: string,
  file: File | Blob
): Promise<string> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const { error } = await supabase.storage.from(bucket).upload(path, file, {
    upsert: false,
  });
  if (error) throw error;
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  return data.publicUrl;
}

export async function getStorageSignedOrPublicUrl(
  bucket: string,
  pathOrUrl: string
): Promise<string> {
  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://') || pathOrUrl.startsWith('data:')) {
    return pathOrUrl;
  }
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.storage.from(bucket).createSignedUrl(pathOrUrl, 3600);
  if (!error && data?.signedUrl) return data.signedUrl;
  return supabase.storage.from(bucket).getPublicUrl(pathOrUrl).data.publicUrl;
}

export function mapUserRowToMember(row: Record<string, unknown>): Member {
  return {
    id: String(row.id || ''),
    member_code: String(row.employee_id || row.member_code || 'BP-0000'),
    name: String(row.full_name || row.name || ''),
    designation: String(row.designation || 'Member'),
    department: String(row.department || ''),
    college_name: row.college_name ? String(row.college_name) : null,
    year_of_study: row.year_of_study ? String(row.year_of_study) : null,
    qualification: row.qualification ? String(row.qualification) : null,
    skills: row.skills ? String(row.skills) : null,
    interests: row.interests ? String(row.interests) : null,
    photo_url: row.photo_url ? String(row.photo_url) : null,
    bio: row.bio ? String(row.bio) : null,
    blood_group: row.blood_group ? String(row.blood_group) : 'O+',
    joining_date: row.joining_date ? String(row.joining_date) : null,
    phone: row.phone ? String(row.phone) : null,
    emergency_phone: row.emergency_phone ? String(row.emergency_phone) : null,
    portfolio_url: row.portfolio_url ? String(row.portfolio_url) : null,
    join_request_id: row.join_request_id ? String(row.join_request_id) : null,
    is_active: row.is_active !== false,
    created_at: String(row.created_at || new Date().toISOString()),
    updated_at: String(row.updated_at || new Date().toISOString()),
  };
}

export function mapJoinRequestRow(row: Record<string, unknown>): JoinRequest {
  const rawStatus = String(row.status || 'pending');
  const status: JoinRequest['status'] =
    rawStatus === 'approved' || rawStatus === 'accepted'
      ? 'accepted'
      : rawStatus === 'rejected'
        ? 'rejected'
        : 'pending';

  return {
    id: String(row.id || ''),
    user_id: row.user_id ? String(row.user_id) : null,
    name: String(row.full_name || row.name || ''),
    email: String(row.email || ''),
    phone: String(row.phone || ''),
    emergency_phone: row.emergency_phone ? String(row.emergency_phone) : '',
    blood_group: row.blood_group ? String(row.blood_group) : 'O+',
    department: String(row.category || row.department || ''),
    college_name: row.college_name ? String(row.college_name) : undefined,
    year_of_study: row.year_of_study ? String(row.year_of_study) : undefined,
    qualification: row.qualification ? String(row.qualification) : undefined,
    skills: row.skills ? String(row.skills) : undefined,
    interests: row.interests ? String(row.interests) : undefined,
    photo_path: row.photo_url
      ? String(row.photo_url)
      : row.photo_path
        ? String(row.photo_path)
        : null,
    introduction: String(row.introduction || ''),
    status,
    designation: row.designation ? String(row.designation) : null,
    reviewed_by: row.reviewed_by ? String(row.reviewed_by) : null,
    reviewed_at: row.reviewed_at ? String(row.reviewed_at) : null,
    created_at: String(row.created_at || new Date().toISOString()),
  };
}
