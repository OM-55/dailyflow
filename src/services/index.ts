import { supabase } from '@/lib/supabaseClient';
import type { ActivityRepository } from './activityRepository';
import {
  LocalStorageCategoryRepository,
  SupabaseCategoryRepository,
  type CategoryRepository,
} from './categoryRepository';
import { LocalStorageActivityRepository } from './localStorageActivityRepository';
import { SupabaseActivityRepository } from './supabaseActivityRepository';

export const localActivityRepository: ActivityRepository =
  new LocalStorageActivityRepository();

export const localCategoryRepository: CategoryRepository =
  new LocalStorageCategoryRepository();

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

export function createCategoryRepository(userId: string | null): CategoryRepository {
  if (supabase && userId) {
    return new SupabaseCategoryRepository(supabase, userId);
  }
  return localCategoryRepository;
}

export type { ActivityRepository } from './activityRepository';
export type { CategoryRepository } from './categoryRepository';
export { LocalStorageActivityRepository } from './localStorageActivityRepository';
export { SupabaseActivityRepository } from './supabaseActivityRepository';
export {
  LocalStorageCategoryRepository,
  SupabaseCategoryRepository,
} from './categoryRepository';
