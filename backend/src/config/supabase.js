import { createClient } from '@supabase/supabase-js';
import { env, isSupabaseBackendConfigured } from './env.js';

// Privileged admin client (service_role) — ONLY lives in backend memory, NEVER exposed to frontend.
export const supabaseAdmin = isSupabaseBackendConfigured
  ? createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })
  : null;

// Public/anon client for verifying user tokens or non-privileged operations
export const supabasePublic =
  env.supabaseUrl && env.supabaseAnonKey && !env.supabaseUrl.includes('your-project-id')
    ? createClient(env.supabaseUrl, env.supabaseAnonKey, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
        },
      })
    : null;
