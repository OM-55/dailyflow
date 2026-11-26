import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_CATEGORIES } from '@/lib/categories';
import { localCategoryRepository, type CategoryRepository } from '@/services';
import type {
  Category,
  CategoryUsageCount,
  CreateCategoryInput,
  UpdateCategoryInput,
} from '@/types/category';

export interface CategoriesState {
  categories: Category[];
  isLoading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  createCategory: (input: CreateCategoryInput) => Promise<Category>;
  updateCategory: (id: string, patch: UpdateCategoryInput) => Promise<Category>;
  countCategoryUsage: (category: Category) => Promise<CategoryUsageCount>;
  deleteCategory: (category: Category, reassignToSlug?: string) => Promise<void>;
}

export function useCategories(
  repository: CategoryRepository = localCategoryRepository,
): CategoriesState {
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);

  const refresh = useCallback(async () => {
    try {
      const loaded = await repository.listCategories();
      if (!mountedRef.current) return;
      setCategories(loaded);
      setError(null);
    } catch (err) {
      if (!mountedRef.current) return;
      setError(err instanceof Error ? err.message : 'Unable to load categories.');
    } finally {
      if (mountedRef.current) setIsLoading(false);
    }
  }, [repository]);

  useEffect(() => {
    mountedRef.current = true;
    setIsLoading(true);
    void refresh();
    return () => {
      mountedRef.current = false;
    };
  }, [refresh]);

  useEffect(() => {
    if (!repository.subscribe) return;
    return repository.subscribe(() => {
      void refresh();
    });
  }, [repository, refresh]);

  const createCategory = useCallback(
    async (input: CreateCategoryInput) => {
      const created = await repository.createCategory(input);
      setCategories((prev) =>
        prev.some((c) => c.id === created.id)
          ? prev.map((c) => (c.id === created.id ? created : c))
          : [...prev, created],
      );
      return created;
    },
    [repository],
  );

  const updateCategory = useCallback(
    async (id: string, patch: UpdateCategoryInput) => {
      const updated = await repository.updateCategory(id, patch);
      setCategories((prev) => prev.map((c) => (c.id === id ? updated : c)));
      return updated;
    },
    [repository],
  );

  const countCategoryUsage = useCallback(
    async (category: Category) => repository.countUsage(category),
    [repository],
  );

  const deleteCategory = useCallback(
    async (category: Category, reassignToSlug = 'other') => {
      await repository.deleteCategory(category, reassignToSlug);
      setCategories((prev) => prev.filter((c) => c.id !== category.id));
    },
    [repository],
  );

  return {
    categories,
    isLoading,
    error,
    refresh,
    createCategory,
    updateCategory,
    countCategoryUsage,
    deleteCategory,
  };
}
