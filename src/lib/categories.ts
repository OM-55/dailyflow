import type { CategoryId } from '@/types/activity';

export interface CategoryMeta {
  id: CategoryId;
  label: string;
  bgVar: string;
  borderVar: string;
  dotVar: string;
  textVar: string;
}

export const CATEGORIES: Record<CategoryId, CategoryMeta> = {
  study: {
    id: 'study',
    label: 'Study',
    bgVar: 'var(--df-cat-study-bg)',
    borderVar: 'var(--df-cat-study-border)',
    dotVar: 'var(--df-cat-study-dot)',
    textVar: 'var(--df-cat-study-text)',
  },
  work: {
    id: 'work',
    label: 'Work',
    bgVar: 'var(--df-cat-work-bg)',
    borderVar: 'var(--df-cat-work-border)',
    dotVar: 'var(--df-cat-work-dot)',
    textVar: 'var(--df-cat-work-text)',
  },
  health: {
    id: 'health',
    label: 'Health',
    bgVar: 'var(--df-cat-health-bg)',
    borderVar: 'var(--df-cat-health-border)',
    dotVar: 'var(--df-cat-health-dot)',
    textVar: 'var(--df-cat-health-text)',
  },
  personal: {
    id: 'personal',
    label: 'Personal',
    bgVar: 'var(--df-cat-personal-bg)',
    borderVar: 'var(--df-cat-personal-border)',
    dotVar: 'var(--df-cat-personal-dot)',
    textVar: 'var(--df-cat-personal-text)',
  },
  errands: {
    id: 'errands',
    label: 'Errands',
    bgVar: 'var(--df-cat-errands-bg)',
    borderVar: 'var(--df-cat-errands-border)',
    dotVar: 'var(--df-cat-errands-dot)',
    textVar: 'var(--df-cat-errands-text)',
  },
  other: {
    id: 'other',
    label: 'Other',
    bgVar: 'var(--df-cat-other-bg)',
    borderVar: 'var(--df-cat-other-border)',
    dotVar: 'var(--df-cat-other-dot)',
    textVar: 'var(--df-cat-other-text)',
  },
};

export const CATEGORY_LIST: CategoryMeta[] = Object.values(CATEGORIES);

export function formatDuration(minutes?: number): string | null {
  if (!minutes || minutes <= 0) return null;
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return remaining === 0 ? `${hours}h` : `${hours}h ${remaining}m`;
}
