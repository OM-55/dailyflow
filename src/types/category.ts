export type CategoryColorToken =
  | 'study'
  | 'work'
  | 'health'
  | 'personal'
  | 'errands'
  | 'entertainment'
  | 'other'
  | 'teal'
  | 'coral'
  | 'olive'
  | 'berry'
  | 'sky';

export interface Category {
  id: string;
  slug: string;
  label: string;
  colorToken: CategoryColorToken;
  sortOrder: number;
  isDefault: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface CreateCategoryInput {
  label: string;
  colorToken: CategoryColorToken;
}

export interface UpdateCategoryInput {
  label?: string;
  colorToken?: CategoryColorToken;
}

export interface CategoryUsageCount {
  scheduledCount: number;
  flexibleCount: number;
  seriesCount: number;
  total: number;
}
