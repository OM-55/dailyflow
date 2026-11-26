import type { CategoryId } from '@/types/activity';
import type { Category, CategoryColorToken } from '@/types/category';

export interface CategoryColorPalette {
  token: CategoryColorToken;
  name: string;
  bgVar: string;
  borderVar: string;
  dotVar: string;
  textVar: string;
}

export const CATEGORY_COLOR_PALETTES: Record<CategoryColorToken, CategoryColorPalette> = {
  study: {
    token: 'study',
    name: 'Indigo',
    bgVar: 'var(--df-cat-study-bg)',
    borderVar: 'var(--df-cat-study-border)',
    dotVar: 'var(--df-cat-study-dot)',
    textVar: 'var(--df-cat-study-text)',
  },
  work: {
    token: 'work',
    name: 'Cobalt',
    bgVar: 'var(--df-cat-work-bg)',
    borderVar: 'var(--df-cat-work-border)',
    dotVar: 'var(--df-cat-work-dot)',
    textVar: 'var(--df-cat-work-text)',
  },
  health: {
    token: 'health',
    name: 'Emerald',
    bgVar: 'var(--df-cat-health-bg)',
    borderVar: 'var(--df-cat-health-border)',
    dotVar: 'var(--df-cat-health-dot)',
    textVar: 'var(--df-cat-health-text)',
  },
  personal: {
    token: 'personal',
    name: 'Amber',
    bgVar: 'var(--df-cat-personal-bg)',
    borderVar: 'var(--df-cat-personal-border)',
    dotVar: 'var(--df-cat-personal-dot)',
    textVar: 'var(--df-cat-personal-text)',
  },
  errands: {
    token: 'errands',
    name: 'Rose',
    bgVar: 'var(--df-cat-errands-bg)',
    borderVar: 'var(--df-cat-errands-border)',
    dotVar: 'var(--df-cat-errands-dot)',
    textVar: 'var(--df-cat-errands-text)',
  },
  entertainment: {
    token: 'entertainment',
    name: 'Violet',
    bgVar: 'var(--df-cat-entertainment-bg)',
    borderVar: 'var(--df-cat-entertainment-border)',
    dotVar: 'var(--df-cat-entertainment-dot)',
    textVar: 'var(--df-cat-entertainment-text)',
  },
  other: {
    token: 'other',
    name: 'Slate',
    bgVar: 'var(--df-cat-other-bg)',
    borderVar: 'var(--df-cat-other-border)',
    dotVar: 'var(--df-cat-other-dot)',
    textVar: 'var(--df-cat-other-text)',
  },
  teal: {
    token: 'teal',
    name: 'Teal',
    bgVar: 'var(--df-cat-teal-bg)',
    borderVar: 'var(--df-cat-teal-border)',
    dotVar: 'var(--df-cat-teal-dot)',
    textVar: 'var(--df-cat-teal-text)',
  },
  coral: {
    token: 'coral',
    name: 'Coral',
    bgVar: 'var(--df-cat-coral-bg)',
    borderVar: 'var(--df-cat-coral-border)',
    dotVar: 'var(--df-cat-coral-dot)',
    textVar: 'var(--df-cat-coral-text)',
  },
  olive: {
    token: 'olive',
    name: 'Olive',
    bgVar: 'var(--df-cat-olive-bg)',
    borderVar: 'var(--df-cat-olive-border)',
    dotVar: 'var(--df-cat-olive-dot)',
    textVar: 'var(--df-cat-olive-text)',
  },
  berry: {
    token: 'berry',
    name: 'Berry',
    bgVar: 'var(--df-cat-berry-bg)',
    borderVar: 'var(--df-cat-berry-border)',
    dotVar: 'var(--df-cat-berry-dot)',
    textVar: 'var(--df-cat-berry-text)',
  },
  sky: {
    token: 'sky',
    name: 'Sky',
    bgVar: 'var(--df-cat-sky-bg)',
    borderVar: 'var(--df-cat-sky-border)',
    dotVar: 'var(--df-cat-sky-dot)',
    textVar: 'var(--df-cat-sky-text)',
  },
};

export const CATEGORY_COLOR_LIST: CategoryColorPalette[] = Object.values(
  CATEGORY_COLOR_PALETTES,
);

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'default-study', slug: 'study', label: 'Study', colorToken: 'study', sortOrder: 0, isDefault: true },
  { id: 'default-work', slug: 'work', label: 'Work', colorToken: 'work', sortOrder: 1, isDefault: true },
  { id: 'default-health', slug: 'health', label: 'Health', colorToken: 'health', sortOrder: 2, isDefault: true },
  { id: 'default-personal', slug: 'personal', label: 'Personal', colorToken: 'personal', sortOrder: 3, isDefault: true },
  { id: 'default-errands', slug: 'errands', label: 'Errands', colorToken: 'errands', sortOrder: 4, isDefault: true },
  { id: 'default-entertainment', slug: 'entertainment', label: 'Entertainment', colorToken: 'entertainment', sortOrder: 5, isDefault: true },
  { id: 'default-other', slug: 'other', label: 'Other', colorToken: 'other', sortOrder: 6, isDefault: true },
];

export interface CategoryDisplay {
  slug: CategoryId;
  label: string;
  colorToken: CategoryColorToken;
  bgVar: string;
  borderVar: string;
  dotVar: string;
  textVar: string;
}

export function getColorPalette(token?: string): CategoryColorPalette {
  if (token && token in CATEGORY_COLOR_PALETTES) {
    return CATEGORY_COLOR_PALETTES[token as CategoryColorToken];
  }
  return CATEGORY_COLOR_PALETTES.other;
}

/**
 * Resolves visual display properties for any default or custom category slug.
 */
export function resolveCategoryDisplay(
  slug: CategoryId,
  categories?: readonly Category[],
): CategoryDisplay {
  const found =
    categories?.find((c) => c.slug === slug) ??
    DEFAULT_CATEGORIES.find((c) => c.slug === slug);

  const palette = getColorPalette(found?.colorToken ?? slug);
  return {
    slug,
    label: found?.label ?? slug.charAt(0).toUpperCase() + slug.slice(1),
    colorToken: palette.token,
    bgVar: palette.bgVar,
    borderVar: palette.borderVar,
    dotVar: palette.dotVar,
    textVar: palette.textVar,
  };
}

export function slugifyCategoryLabel(label: string): string {
  const base = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `category-${Date.now().toString(36)}`;
}

// Backward-compatible exports for static previews (e.g. Hero Preview)
export const CATEGORIES: Record<string, CategoryDisplay> = Object.fromEntries(
  DEFAULT_CATEGORIES.map((c) => [c.slug, resolveCategoryDisplay(c.slug, DEFAULT_CATEGORIES)]),
);

export const CATEGORY_LIST: CategoryDisplay[] = DEFAULT_CATEGORIES.map((c) =>
  resolveCategoryDisplay(c.slug, DEFAULT_CATEGORIES),
);

export function formatDuration(minutes?: number): string | null {
  if (!minutes || minutes <= 0) return null;
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return remaining === 0 ? `${hours}h` : `${hours}h ${remaining}m`;
}
