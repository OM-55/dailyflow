import type { SupabaseClient } from '@supabase/supabase-js';
import { DEFAULT_CATEGORIES, slugifyCategoryLabel } from '@/lib/categories';
import type { Activity } from '@/types/activity';
import type {
  Category,
  CategoryColorToken,
  CategoryUsageCount,
  CreateCategoryInput,
  UpdateCategoryInput,
} from '@/types/category';

const CATEGORIES_STORAGE_KEY = 'dailyflow:v1:categories';
const ACTIVITIES_STORAGE_KEY = 'dailyflow:v1:activities';
const SERIES_STORAGE_KEY = 'dailyflow:v1:recurring_series';

export interface CategoryRepository {
  listCategories(): Promise<Category[]>;
  createCategory(input: CreateCategoryInput): Promise<Category>;
  updateCategory(id: string, patch: UpdateCategoryInput): Promise<Category>;
  countUsage(category: Category): Promise<CategoryUsageCount>;
  deleteCategory(category: Category, reassignToSlug?: string): Promise<void>;
  subscribe?(onRemoteChange: () => void): () => void;
}

interface CategoryRow {
  id: string;
  user_id: string;
  slug: string;
  label: string;
  color_token: string;
  sort_order: number;
  is_default?: boolean;
  created_at: string;
  updated_at: string;
}

const DEFAULT_SLUG_SET = new Set(DEFAULT_CATEGORIES.map((c) => c.slug));

function mapCategoryRow(row: CategoryRow): Category {
  return {
    id: row.id,
    slug: row.slug,
    label: row.label,
    colorToken: (row.color_token || 'other') as CategoryColorToken,
    sortOrder: row.sort_order,
    isDefault: row.is_default ?? DEFAULT_SLUG_SET.has(row.slug),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `cat_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function ensureDefaultCategoriesLocal(existing: Category[]): Category[] {
  const result = [...existing];
  const existingSlugs = new Set(result.map((c) => c.slug));
  let changed = false;

  for (const def of DEFAULT_CATEGORIES) {
    if (!existingSlugs.has(def.slug)) {
      result.push({ ...def });
      existingSlugs.add(def.slug);
      changed = true;
    }
  }

  result.sort((a, b) => a.sortOrder - b.sortOrder);
  if (changed) {
    window.localStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(result));
  }
  return result;
}

export class LocalStorageCategoryRepository implements CategoryRepository {
  private load(): Category[] {
    try {
      const raw = window.localStorage.getItem(CATEGORIES_STORAGE_KEY);
      if (!raw) {
        const seeded = DEFAULT_CATEGORIES.map((c) => ({ ...c }));
        window.localStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(seeded));
        return seeded;
      }
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return DEFAULT_CATEGORIES.map((c) => ({ ...c }));
      return ensureDefaultCategoriesLocal(parsed as Category[]);
    } catch {
      return DEFAULT_CATEGORIES.map((c) => ({ ...c }));
    }
  }

  private save(categories: Category[]): void {
    window.localStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(categories));
  }

  async listCategories(): Promise<Category[]> {
    return this.load();
  }

  async createCategory(input: CreateCategoryInput): Promise<Category> {
    const categories = this.load();
    const label = input.label.trim();
    if (!label) throw new Error('Category name is required.');

    const duplicate = categories.some(
      (c) => c.label.trim().toLowerCase() === label.toLowerCase(),
    );
    if (duplicate) {
      throw new Error(`A category named "${label}" already exists.`);
    }

    const existingSlugs = new Set(categories.map((c) => c.slug));
    let slug = slugifyCategoryLabel(label);
    let suffix = 2;
    while (existingSlugs.has(slug)) {
      slug = `${slugifyCategoryLabel(label)}-${suffix++}`;
    }

    const now = new Date().toISOString();
    const created: Category = {
      id: generateId(),
      slug,
      label,
      colorToken: input.colorToken,
      sortOrder:
        categories.length > 0
          ? Math.max(...categories.map((c) => c.sortOrder)) + 1
          : 0,
      isDefault: false,
      createdAt: now,
      updatedAt: now,
    };

    this.save([...categories, created]);
    return created;
  }

  async updateCategory(id: string, patch: UpdateCategoryInput): Promise<Category> {
    const categories = this.load();
    const index = categories.findIndex((c) => c.id === id);
    if (index === -1) throw new Error('Category not found.');

    const current = categories[index];
    const nextLabel = patch.label !== undefined ? patch.label.trim() : current.label;
    if (!nextLabel) throw new Error('Category name is required.');

    const duplicate = categories.some(
      (c) => c.id !== id && c.label.trim().toLowerCase() === nextLabel.toLowerCase(),
    );
    if (duplicate) {
      throw new Error(`A category named "${nextLabel}" already exists.`);
    }

    const updated: Category = {
      ...current,
      label: nextLabel,
      colorToken: patch.colorToken ?? current.colorToken,
      updatedAt: new Date().toISOString(),
    };

    const next = [...categories];
    next[index] = updated;
    this.save(next);
    return updated;
  }

  async countUsage(category: Category): Promise<CategoryUsageCount> {
    let scheduledCount = 0;
    let flexibleCount = 0;
    let seriesCount = 0;

    try {
      const activities = JSON.parse(
        window.localStorage.getItem(ACTIVITIES_STORAGE_KEY) || '[]',
      ) as Activity[];
      for (const a of activities) {
        if (a.category !== category.slug) continue;
        if (a.kind === 'scheduled') scheduledCount += 1;
        else if (a.status !== 'discarded') flexibleCount += 1;
      }
    } catch {
      // ignore
    }

    try {
      const series = JSON.parse(
        window.localStorage.getItem(SERIES_STORAGE_KEY) || '[]',
      ) as Array<{ category: string }>;
      seriesCount = series.filter((s) => s.category === category.slug).length;
    } catch {
      // ignore
    }

    return {
      scheduledCount,
      flexibleCount,
      seriesCount,
      total: scheduledCount + flexibleCount + seriesCount,
    };
  }

  async deleteCategory(category: Category, reassignToSlug = 'other'): Promise<void> {
    if (category.slug === 'other') {
      throw new Error('The default "Other" category cannot be deleted.');
    }

    const targetSlug = reassignToSlug === category.slug ? 'other' : reassignToSlug;

    // Safely reassign all activities first — never delete user activities
    try {
      const activities = JSON.parse(
        window.localStorage.getItem(ACTIVITIES_STORAGE_KEY) || '[]',
      ) as Activity[];
      let touched = false;
      const updated = activities.map((a) => {
        if (a.category === category.slug) {
          touched = true;
          return { ...a, category: targetSlug, updatedAt: new Date().toISOString() };
        }
        return a;
      });
      if (touched) {
        window.localStorage.setItem(ACTIVITIES_STORAGE_KEY, JSON.stringify(updated));
      }
    } catch {
      // ignore
    }

    try {
      const series = JSON.parse(
        window.localStorage.getItem(SERIES_STORAGE_KEY) || '[]',
      ) as Array<{ category: string; updatedAt?: string }>;
      let touched = false;
      const updated = series.map((s) => {
        if (s.category === category.slug) {
          touched = true;
          return { ...s, category: targetSlug, updatedAt: new Date().toISOString() };
        }
        return s;
      });
      if (touched) {
        window.localStorage.setItem(SERIES_STORAGE_KEY, JSON.stringify(updated));
      }
    } catch {
      // ignore
    }

    const remaining = this.load().filter((c) => c.id !== category.id);
    this.save(remaining);
  }
}

export class SupabaseCategoryRepository implements CategoryRepository {
  private readonly client: SupabaseClient;
  private readonly userId: string;

  constructor(client: SupabaseClient, userId: string) {
    this.client = client;
    this.userId = userId;
  }

  async listCategories(): Promise<Category[]> {
    const { data, error } = await this.client
      .from('categories')
      .select('*')
      .eq('user_id', this.userId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (error) {
      throw new Error(`Failed to load categories: ${error.message}`);
    }

    const rows = (data ?? []) as CategoryRow[];

    // Idempotently ensure Entertainment exists if migration ran partially or legacy user
    const hasEntertainment = rows.some(
      (r) => r.slug === 'entertainment' || r.label.trim().toLowerCase() === 'entertainment',
    );
    if (!hasEntertainment && rows.length > 0) {
      const { data: inserted } = await this.client
        .from('categories')
        .upsert(
          {
            user_id: this.userId,
            slug: 'entertainment',
            label: 'Entertainment',
            color_token: 'entertainment',
            sort_order: 5,
            is_default: true,
          },
          { onConflict: 'user_id,slug', ignoreDuplicates: true },
        )
        .select('*')
        .maybeSingle();

      if (inserted) {
        rows.push(inserted as CategoryRow);
        rows.sort((a, b) => a.sort_order - b.sort_order);
      }
    }

    return rows.length > 0 ? rows.map(mapCategoryRow) : DEFAULT_CATEGORIES;
  }

  async createCategory(input: CreateCategoryInput): Promise<Category> {
    const label = input.label.trim();
    if (!label) throw new Error('Category name is required.');

    const existing = await this.listCategories();
    const duplicate = existing.some(
      (c) => c.label.trim().toLowerCase() === label.toLowerCase(),
    );
    if (duplicate) {
      throw new Error(`A category named "${label}" already exists.`);
    }

    const existingSlugs = new Set(existing.map((c) => c.slug));
    let slug = slugifyCategoryLabel(label);
    let suffix = 2;
    while (existingSlugs.has(slug)) {
      slug = `${slugifyCategoryLabel(label)}-${suffix++}`;
    }

    const nextOrder =
      existing.length > 0 ? Math.max(...existing.map((c) => c.sortOrder)) + 1 : 0;

    const { data, error } = await this.client
      .from('categories')
      .insert({
        user_id: this.userId,
        slug,
        label,
        color_token: input.colorToken,
        sort_order: nextOrder,
        is_default: false,
      })
      .select('*')
      .single();

    if (error || !data) {
      if (error?.code === '23505') {
        throw new Error(`A category named "${label}" already exists.`);
      }
      throw new Error(`Failed to create category: ${error?.message ?? 'Unknown error'}`);
    }

    return mapCategoryRow(data as CategoryRow);
  }

  async updateCategory(id: string, patch: UpdateCategoryInput): Promise<Category> {
    const existing = await this.listCategories();
    const current = existing.find((c) => c.id === id);
    if (!current) throw new Error('Category not found.');

    const nextLabel = patch.label !== undefined ? patch.label.trim() : current.label;
    if (!nextLabel) throw new Error('Category name is required.');

    const duplicate = existing.some(
      (c) => c.id !== id && c.label.trim().toLowerCase() === nextLabel.toLowerCase(),
    );
    if (duplicate) {
      throw new Error(`A category named "${nextLabel}" already exists.`);
    }

    const payload: Record<string, unknown> = { label: nextLabel };
    if (patch.colorToken !== undefined) payload.color_token = patch.colorToken;

    const { data, error } = await this.client
      .from('categories')
      .update(payload)
      .eq('user_id', this.userId)
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      if (error?.code === '23505') {
        throw new Error(`A category named "${nextLabel}" already exists.`);
      }
      throw new Error(`Failed to update category: ${error?.message ?? 'Unknown error'}`);
    }

    return mapCategoryRow(data as CategoryRow);
  }

  async countUsage(category: Category): Promise<CategoryUsageCount> {
    const [schedRes, flexRes, seriesRes] = await Promise.all([
      this.client
        .from('scheduled_events')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', this.userId)
        .eq('category_slug', category.slug),
      this.client
        .from('flexible_tasks')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', this.userId)
        .eq('category_slug', category.slug)
        .neq('status', 'discarded'),
      this.client
        .from('recurring_task_series')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', this.userId)
        .eq('category_slug', category.slug),
    ]);

    const scheduledCount = schedRes.count ?? 0;
    const flexibleCount = flexRes.count ?? 0;
    const seriesCount = seriesRes.error ? 0 : (seriesRes.count ?? 0);

    return {
      scheduledCount,
      flexibleCount,
      seriesCount,
      total: scheduledCount + flexibleCount + seriesCount,
    };
  }

  async deleteCategory(category: Category, reassignToSlug = 'other'): Promise<void> {
    if (category.slug === 'other') {
      throw new Error('The default "Other" category cannot be deleted.');
    }

    const targetSlug = reassignToSlug === category.slug ? 'other' : reassignToSlug;
    const allCategories = await this.listCategories();
    const targetCategory = allCategories.find((c) => c.slug === targetSlug);
    const targetCategoryId = targetCategory?.id ?? null;

    // 1. Safely reassign ALL activities & recurring series BEFORE deleting the category
    const [schedUpdate, flexUpdate, seriesUpdate] = await Promise.all([
      this.client
        .from('scheduled_events')
        .update({ category_slug: targetSlug, category_id: targetCategoryId })
        .eq('user_id', this.userId)
        .eq('category_slug', category.slug),
      this.client
        .from('flexible_tasks')
        .update({ category_slug: targetSlug, category_id: targetCategoryId })
        .eq('user_id', this.userId)
        .eq('category_slug', category.slug),
      this.client
        .from('recurring_task_series')
        .update({ category_slug: targetSlug, category_id: targetCategoryId })
        .eq('user_id', this.userId)
        .eq('category_slug', category.slug),
    ]);

    if (schedUpdate.error) {
      throw new Error(`Failed to reassign scheduled events: ${schedUpdate.error.message}`);
    }
    if (flexUpdate.error) {
      throw new Error(`Failed to reassign flexible tasks: ${flexUpdate.error.message}`);
    }
    if (seriesUpdate.error && seriesUpdate.error.code !== '42P01') {
      throw new Error(`Failed to reassign recurring tasks: ${seriesUpdate.error.message}`);
    }

    // 2. Delete the category only after every reference has been safely reassigned
    const { error: deleteErr } = await this.client
      .from('categories')
      .delete()
      .eq('user_id', this.userId)
      .eq('id', category.id);

    if (deleteErr) {
      throw new Error(`Failed to delete category: ${deleteErr.message}`);
    }
  }

  subscribe(onRemoteChange: () => void): () => void {
    let timer: ReturnType<typeof setTimeout> | null = null;
    const trigger = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(onRemoteChange, 150);
    };

    const channel = this.client
      .channel(`dailyflow-categories:${this.userId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'categories',
          filter: `user_id=eq.${this.userId}`,
        },
        trigger,
      )
      .subscribe();

    return () => {
      if (timer) clearTimeout(timer);
      void this.client.removeChannel(channel);
    };
  }
}
