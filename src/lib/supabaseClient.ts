import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { env } from './env';

/**
 * Shared Supabase browser client.
 * Returns null when VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are omitted,
 * allowing seamless fallback to LocalStorageActivityRepository in local dev.
 */
export const supabase: SupabaseClient | null = env.isSupabaseConfigured
  ? createClient(env.supabaseUrl!, env.supabaseAnonKey!, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;
