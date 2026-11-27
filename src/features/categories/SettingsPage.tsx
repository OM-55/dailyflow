import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarDays,
  Check,
  Loader2,
  Monitor,
  Moon,
  Pencil,
  Plus,
  Sun,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import { NotificationsSettingsSection } from '@/features/notifications/NotificationsSettingsSection';
import type { NotificationsState } from '@/features/notifications/useNotifications';
import { CATEGORY_COLOR_LIST, getColorPalette } from '@/lib/categories';
import { cn } from '@/lib/cn';
import type { Activity } from '@/types/activity';
import type {
  Category,
  CategoryColorToken,
  CategoryUsageCount,
} from '@/types/category';
import type { ThemeMode, ThemePreference } from '@/types/calendar';
import type { CategoriesState } from './useCategories';

export interface SettingsPageProps {
  categoriesState: CategoriesState;
  notificationsState?: NotificationsState;
  activities?: readonly Activity[];
  theme: ThemeMode;
  themePreference: ThemePreference;
  onToggleTheme: () => void;
  onSetThemePreference: (pref: ThemePreference) => void;
  onCategoriesMutated?: () => Promise<void>;
}

export function SettingsPage({
  categoriesState,
  notificationsState,
  activities,
  theme,
  themePreference,
  onToggleTheme,
  onSetThemePreference,
  onCategoriesMutated,
}: SettingsPageProps) {
  const { categories } = categoriesState;

  // Add / Edit modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [label, setLabel] = useState('');
  const [colorToken, setColorToken] = useState<CategoryColorToken>('teal');
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Delete + safe reassignment modal state
  const [deletingCategory, setDeletingCategory] = useState<Category | null>(null);
  const [usageCount, setUsageCount] = useState<CategoryUsageCount | null>(null);
  const [checkingUsage, setCheckingUsage] = useState(false);
  const [reassignSlug, setReassignSlug] = useState<string>('other');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const openCreate = () => {
    setEditingCategory(null);
    setLabel('');
    setColorToken('teal');
    setFormError(null);
    setEditorOpen(true);
  };

  const openEdit = (cat: Category) => {
    setEditingCategory(cat);
    setLabel(cat.label);
    setColorToken(cat.colorToken);
    setFormError(null);
    setEditorOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const trimmed = label.trim();
    if (!trimmed) {
      setFormError('Please enter a category name.');
      return;
    }

    setIsSaving(true);
    try {
      if (editingCategory) {
        await categoriesState.updateCategory(editingCategory.id, {
          label: trimmed,
          colorToken,
        });
      } else {
        await categoriesState.createCategory({
          label: trimmed,
          colorToken,
        });
      }
      setEditorOpen(false);
      await onCategoriesMutated?.();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to save category.');
    } finally {
      setIsSaving(false);
    }
  };

  const openDeleteDialog = async (cat: Category) => {
    setDeletingCategory(cat);
    setUsageCount(null);
    setDeleteError(null);
    setReassignSlug('other');
    setCheckingUsage(true);
    try {
      const count = await categoriesState.countCategoryUsage(cat);
      setUsageCount(count);
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Unable to check category usage.',
      );
    } finally {
      setCheckingUsage(false);
    }
  };

  const handleConfirmDelete = async (targetSlug: string) => {
    if (!deletingCategory) return;
    setDeleteError(null);
    setIsDeleting(true);
    try {
      await categoriesState.deleteCategory(deletingCategory, targetSlug);
      setDeletingCategory(null);
      await onCategoriesMutated?.();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Unable to delete category.');
    } finally {
      setIsDeleting(false);
    }
  };

  const defaultCategories = categories.filter((c) => c.isDefault);
  const customCategories = categories.filter((c) => !c.isDefault);
  const reassignmentTargets = deletingCategory
    ? categories.filter((c) => c.slug !== deletingCategory.slug)
    : [];

  return (
    <div className="min-h-screen w-full bg-canvas text-ink-primary transition-colors duration-200">
      {/* Header */}
      <header className="sticky top-0 z-20 w-full border-b border-border-subtle bg-surface/95 backdrop-blur-md shadow-[var(--df-shadow-xs)]">
        <div className="mx-auto flex w-full max-w-4xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              to="/app"
              className="inline-flex h-8 items-center gap-1.5 rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface px-2.5 text-xs font-medium text-ink-secondary hover:bg-subtle hover:text-ink-primary transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Calendar</span>
            </Link>
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-[6px] bg-accent text-ink-inverse">
                <CalendarDays className="h-3.5 w-3.5" />
              </div>
              <h1 className="text-base font-semibold tracking-tight text-ink-primary">
                Settings
              </h1>
            </div>
          </div>

          <Button
            variant="secondary"
            size="icon"
            onClick={onToggleTheme}
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          >
            {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          </Button>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {/* Notifications & Reminders Section (M7.2) */}
        {notificationsState && (
          <NotificationsSettingsSection
            notifications={notificationsState}
            activities={activities}
          />
        )}

        {/* Category Management Section */}
        <section aria-labelledby="categories-settings-heading" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2
                id="categories-settings-heading"
                className="text-lg font-semibold tracking-tight text-ink-primary"
              >
                Category Management
              </h2>
              <p className="mt-0.5 text-xs sm:text-sm text-ink-secondary">
                Customize default categories or create your own. Deleting a category
                never deletes your activities.
              </p>
            </div>
            <Button variant="primary" size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              <span>Add Category</span>
            </Button>
          </div>

          {categoriesState.error && (
            <div
              role="alert"
              className="rounded-[var(--df-radius-sm)] border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
            >
              {categoriesState.error}
            </div>
          )}

          {/* Custom Categories */}
          <Card elevated className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-border-subtle bg-surface px-4 py-3">
              <div className="flex items-center gap-2">
                <Tag className="h-4 w-4 text-accent" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                  Custom Categories ({customCategories.length})
                </h3>
              </div>
            </div>

            {customCategories.length === 0 ? (
              <div className="px-4 py-7 text-center">
                <p className="text-sm font-medium text-ink-primary">
                  No custom categories yet
                </p>
                <p className="mt-1 text-xs text-ink-muted">
                  Create categories like Gaming, Fitness, Side Projects, or Reading.
                </p>
                <Button variant="secondary" size="sm" onClick={openCreate} className="mt-3">
                  <Plus className="h-3.5 w-3.5" />
                  <span>Create your first category</span>
                </Button>
              </div>
            ) : (
              <ul className="divide-y divide-border-subtle">
                {customCategories.map((cat) => (
                  <li
                    key={cat.id}
                    data-testid="custom-category-row"
                    className="flex items-center justify-between gap-3 px-4 py-3 bg-surface hover:bg-surface-muted transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <Badge categoryColor={cat.colorToken} showDot>
                        {cat.label}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEdit(cat)}
                        aria-label={`Edit category ${cat.label}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Edit</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => void openDeleteDialog(cat)}
                        aria-label={`Delete category ${cat.label}`}
                        className="text-danger hover:bg-danger-soft hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Delete</span>
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {/* Default Categories */}
          <Card elevated className="overflow-hidden">
            <div className="border-b border-border-subtle bg-surface px-4 py-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                Default Categories ({defaultCategories.length})
              </h3>
            </div>
            <ul className="divide-y divide-border-subtle">
              {defaultCategories.map((cat) => {
                const isOther = cat.slug === 'other';
                return (
                  <li
                    key={cat.id}
                    data-testid="default-category-row"
                    className="flex items-center justify-between gap-3 px-4 py-3 bg-surface hover:bg-surface-muted transition-colors"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Badge categoryColor={cat.colorToken} showDot>
                        {cat.label}
                      </Badge>
                      {isOther && (
                        <span className="text-[11px] text-ink-muted">Fallback</span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEdit(cat)}
                        aria-label={`Edit category ${cat.label}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span className="hidden sm:inline">Edit</span>
                      </Button>
                      {!isOther && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void openDeleteDialog(cat)}
                          aria-label={`Delete category ${cat.label}`}
                          className="text-danger hover:bg-danger-soft hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span className="hidden sm:inline">Delete</span>
                        </Button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Card>
        </section>

        {/* Appearance Section */}
        <section aria-labelledby="appearance-settings-heading" className="space-y-3">
          <h2
            id="appearance-settings-heading"
            className="text-lg font-semibold tracking-tight text-ink-primary"
          >
            Appearance
          </h2>
          <Card elevated className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-ink-primary">Theme preference</p>
              <p className="text-xs text-ink-secondary">
                Saved locally and synchronized to your account across devices.
              </p>
            </div>
            <div
              className="inline-flex items-center rounded-[var(--df-radius-sm)] border border-border-subtle bg-subtle p-0.5 gap-0.5"
              role="group"
              aria-label="Theme preference"
            >
              {(
                [
                  { id: 'light', label: 'Light', icon: Sun },
                  { id: 'dark', label: 'Dark', icon: Moon },
                  { id: 'system', label: 'System', icon: Monitor },
                ] as const
              ).map(({ id, label: optLabel, icon: Icon }) => {
                const active = themePreference === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSetThemePreference(id)}
                    aria-pressed={active}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-[6px] px-3 py-1.5 text-xs font-medium cursor-pointer transition-colors',
                      active
                        ? 'bg-surface text-accent-text font-semibold shadow-[var(--df-shadow-xs)]'
                        : 'text-ink-secondary hover:text-ink-primary',
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{optLabel}</span>
                  </button>
                );
              })}
            </div>
          </Card>
        </section>
      </main>

      {/* Add / Edit Category Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={editingCategory ? 'Edit category' : 'Add category'}
          onClick={() => !isSaving && setEditorOpen(false)}
        >
          <Card
            elevated
            className="w-full max-w-md overflow-hidden shadow-[var(--df-shadow-md)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-border-subtle bg-surface px-5 py-4">
              <h3 className="text-sm font-semibold text-ink-primary">
                {editingCategory ? 'Edit Category' : 'Add Category'}
              </h3>
              <Button
                variant="ghost"
                size="icon"
                disabled={isSaving}
                onClick={() => setEditorOpen(false)}
                aria-label="Close category dialog"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={handleSaveCategory} className="p-5 space-y-4">
              <div>
                <label
                  htmlFor="category-name-input"
                  className="mb-1.5 block text-xs font-semibold text-ink-secondary"
                >
                  Category Name
                </label>
                <input
                  id="category-name-input"
                  type="text"
                  value={label}
                  onChange={(e) => setLabel(e.target.value)}
                  placeholder="e.g., Gaming, Fitness, Side Projects"
                  autoFocus
                  required
                  className="w-full rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface-muted px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none"
                />
              </div>

              <div>
                <span className="mb-2 block text-xs font-semibold text-ink-secondary">
                  Color
                </span>
                <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                  {CATEGORY_COLOR_LIST.map((swatch) => {
                    const selected = colorToken === swatch.token;
                    return (
                      <button
                        key={swatch.token}
                        type="button"
                        onClick={() => setColorToken(swatch.token)}
                        aria-label={swatch.name}
                        aria-pressed={selected}
                        title={swatch.name}
                        className={cn(
                          'flex h-9 items-center justify-center rounded-[var(--df-radius-sm)] border transition-all cursor-pointer',
                          selected ? 'ring-2 ring-accent ring-offset-1' : 'hover:scale-105',
                        )}
                        style={{
                          backgroundColor: swatch.bgVar,
                          borderColor: swatch.borderVar,
                        }}
                      >
                        <span
                          className="flex h-4 w-4 items-center justify-center rounded-full"
                          style={{ backgroundColor: swatch.dotVar }}
                        >
                          {selected && <Check className="h-2.5 w-2.5 text-white stroke-[3]" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center gap-2 rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface-muted px-3 py-2">
                <span className="text-xs text-ink-muted">Preview:</span>
                <Badge categoryColor={colorToken} showDot>
                  {label.trim() || 'Category Name'}
                </Badge>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="rounded-[var(--df-radius-sm)] border border-danger-border bg-danger-soft px-3 py-2 text-xs font-medium text-danger"
                >
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={isSaving}
                  onClick={() => setEditorOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="submit" variant="primary" size="sm" disabled={isSaving}>
                  {isSaving ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : editingCategory ? (
                    <span>Save Changes</span>
                  ) : (
                    <span>Create Category</span>
                  )}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Safe Category Delete & Reassignment Confirmation Dialog */}
      {deletingCategory && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label={`Delete category ${deletingCategory.label}`}
          onClick={() => !isDeleting && setDeletingCategory(null)}
        >
          <Card
            elevated
            className="w-full max-w-md overflow-hidden shadow-[var(--df-shadow-md)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3 border-b border-border-subtle bg-surface px-5 py-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--df-radius-sm)] bg-danger-soft text-danger border border-danger-border">
                <AlertTriangle className="h-4.5 w-4.5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-ink-primary">
                  Delete &ldquo;{deletingCategory.label}&rdquo;?
                </h3>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Your activities will never be deleted.
                </p>
              </div>
            </div>

            <div className="p-5 space-y-4">
              {checkingUsage ? (
                <div className="flex items-center gap-2 text-xs text-ink-secondary py-2">
                  <Loader2 className="h-4 w-4 animate-spin text-accent" />
                  <span>Checking assigned activities...</span>
                </div>
              ) : usageCount && usageCount.total > 0 ? (
                <div className="space-y-3">
                  <p className="text-xs sm:text-sm text-ink-primary leading-relaxed">
                    <strong>{usageCount.total}</strong> existing{' '}
                    {usageCount.total === 1 ? 'item uses' : 'items use'} this category.
                    Choose where to reassign them before deleting:
                  </p>

                  <div>
                    <label
                      htmlFor="reassign-category-select"
                      className="mb-1.5 block text-xs font-semibold text-ink-secondary"
                    >
                      Reassign existing activities to
                    </label>
                    <select
                      id="reassign-category-select"
                      value={reassignSlug}
                      onChange={(e) => setReassignSlug(e.target.value)}
                      className="w-full rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface-muted px-3 py-2 text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none"
                    >
                      {reassignmentTargets.map((target) => (
                        <option key={target.id} value={target.slug}>
                          {target.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={isDeleting}
                      onClick={() => setDeletingCategory(null)}
                    >
                      Cancel
                    </Button>
                    {reassignSlug !== 'other' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={isDeleting}
                        onClick={() => void handleConfirmDelete('other')}
                      >
                        Move to Other &amp; Delete
                      </Button>
                    )}
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={isDeleting}
                      onClick={() => void handleConfirmDelete(reassignSlug)}
                      className="bg-danger hover:bg-danger/90 text-white"
                    >
                      {isDeleting ? 'Reassigning...' : 'Reassign & Delete'}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-xs sm:text-sm text-ink-secondary">
                    No active activities currently use this category. Are you sure you want
                    to delete it?
                  </p>
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={isDeleting}
                      onClick={() => setDeletingCategory(null)}
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={isDeleting}
                      onClick={() => void handleConfirmDelete('other')}
                      className="bg-danger hover:bg-danger/90 text-white"
                    >
                      {isDeleting ? 'Deleting...' : 'Delete Category'}
                    </Button>
                  </div>
                </div>
              )}

              {deleteError && (
                <div
                  role="alert"
                  className="rounded-[var(--df-radius-sm)] border border-danger-border bg-danger-soft px-3 py-2 text-xs font-medium text-danger"
                >
                  {deleteError}
                </div>
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

// Keep unused import check clean
void getColorPalette;
