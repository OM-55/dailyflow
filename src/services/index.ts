import { supabase } from '@/lib/supabaseClient';
import type { ActivityRepository } from './activityRepository';
import {
  LocalStorageCategoryRepository,
  SupabaseCategoryRepository,
  type CategoryRepository,
} from './categoryRepository';
import { LocalStorageActivityRepository } from './localStorageActivityRepository';
import {
  LocalStorageNotificationRepository,
  SupabaseNotificationRepository,
  type NotificationRepository,
} from './notificationRepository';
import { SupabaseActivityRepository } from './supabaseActivityRepository';

export const localActivityRepository: ActivityRepository =
  new LocalStorageActivityRepository();

export const localCategoryRepository: CategoryRepository =
  new LocalStorageCategoryRepository();

export const localNotificationRepository: NotificationRepository =
  new LocalStorageNotificationRepository();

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

export function createNotificationRepository(
  userId: string | null,
): NotificationRepository {
  if (supabase && userId) {
    return new SupabaseNotificationRepository(supabase, userId);
  }
  return localNotificationRepository;
}

export type { ActivityRepository } from './activityRepository';
export type { CategoryRepository } from './categoryRepository';
export type { NotificationRepository } from './notificationRepository';
export { LocalStorageActivityRepository } from './localStorageActivityRepository';
export { SupabaseActivityRepository } from './supabaseActivityRepository';
export {
  LocalStorageCategoryRepository,
  SupabaseCategoryRepository,
} from './categoryRepository';
export {
  LocalStorageNotificationRepository,
  SupabaseNotificationRepository,
} from './notificationRepository';
