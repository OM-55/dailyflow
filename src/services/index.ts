import { supabase } from '@/lib/supabaseClient';
import type { ActivityRepository } from './activityRepository';
import { LocalStorageActivityRepository } from './localStorageActivityRepository';
import { SupabaseActivityRepository } from './supabaseActivityRepository';

export const localActivityRepository: ActivityRepository =
  new LocalStorageActivityRepository();

/**
 * Resolves the active ActivityRepository for the current session.
 * - Authenticated with Supabase configured -> SupabaseActivityRepository
 * - Unconfigured local dev fallback -> LocalStorageActivityRepository
 */
export function createActivityRepository(userId: string | null): ActivityRepository {
  if (supabase && userId) {
    return new SupabaseActivityRepository(supabase, userId);
  }
  return localActivityRepository;
}

export type { ActivityRepository } from './activityRepository';
export { LocalStorageActivityRepository } from './localStorageActivityRepository';
export { SupabaseActivityRepository } from './supabaseActivityRepository';
