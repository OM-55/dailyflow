import { useEffect, useState } from 'react';
import { CalendarClock, CheckCircle2, Trash2, X } from 'lucide-react';
import { Button, Card, SegmentedControl } from '@/components/ui';
import { CATEGORY_LIST } from '@/lib/categories';
import { cn } from '@/lib/cn';
import { PRIORITY_LIST } from '@/lib/priorities';
import type {
  Activity,
  ActivityKind,
  CategoryId,
  CreateActivityInput,
  ISODateString,
  TaskPriority,
  UpdateActivityInput,
} from '@/types/activity';

const KIND_OPTIONS = [
  { value: 'scheduled' as const, label: 'Scheduled Event' },
  { value: 'flexible' as const, label: 'Flexible Task' },
];

const DURATION_PRESETS = [
  { label: '15m', minutes: 15 },
  { label: '30m', minutes: 30 },
  { label: '1h', minutes: 60 },
  { label: '1.5h', minutes: 90 },
  { label: '2h', minutes: 120 },
];

const REMINDER_OPTIONS = [
  { label: 'None', value: '' },
  { label: '5 minutes before', value: '5' },
  { label: '10 minutes before', value: '10' },
  { label: '15 minutes before', value: '15' },
  { label: '30 minutes before', value: '30' },
  { label: '1 hour before', value: '60' },
];

export interface ActivityModalProps {
  open: boolean;
  defaultDate: ISODateString;
  editingActivity: Activity | null;
  onCreate: (input: CreateActivityInput) => Promise<unknown>;
  onUpdate: (id: string, patch: UpdateActivityInput) => Promise<unknown>;
  onDelete: (id: string) => Promise<void>;
  onClose: () => void;
}

export function ActivityModal({
  open,
  defaultDate,
  editingActivity,
  onCreate,
  onUpdate,
  onDelete,
  onClose,
}: ActivityModalProps) {
  const isEditing = Boolean(editingActivity);

  const [kind, setKind] = useState<ActivityKind>('flexible');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [category, setCategory] = useState<CategoryId>('study');
  const [description, setDescription] = useState('');
  const [completed, setCompleted] = useState(false);

  // Scheduled Event fields
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [location, setLocation] = useState('');
  const [reminderMinutes, setReminderMinutes] = useState('');

  // Flexible Task fields
  const [durationMinutes, setDurationMinutes] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [notes, setNotes] = useState('');
  const [reminderTime, setReminderTime] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;

    setError(null);
    setConfirmingDelete(false);
    setIsSubmitting(false);

    if (editingActivity) {
      setKind(editingActivity.kind);
      setTitle(editingActivity.title);
      setDate(editingActivity.date);
      setCategory(editingActivity.category);
      setDescription(editingActivity.description ?? '');
      setCompleted(editingActivity.completed);

      if (editingActivity.kind === 'scheduled') {
        setStartTime(editingActivity.startTime);
        setEndTime(editingActivity.endTime);
        setLocation(editingActivity.location ?? '');
        setReminderMinutes(
          editingActivity.reminderMinutes !== undefined
            ? String(editingActivity.reminderMinutes)
            : '',
        );
        setDurationMinutes('');
        setPriority('medium');
        setNotes('');
        setReminderTime('');
      } else {
        setDurationMinutes(
          editingActivity.estimatedMinutes !== undefined
            ? String(editingActivity.estimatedMinutes)
            : '',
        );
        setPriority(editingActivity.priority);
        setNotes(editingActivity.notes ?? '');
        setReminderTime(editingActivity.reminderTime ?? '');
        setStartTime('09:00');
        setEndTime('10:00');
        setLocation('');
        setReminderMinutes('');
      }
    } else {
      setKind('flexible');
      setTitle('');
      setDate(defaultDate);
      setCategory('study');
      setDescription('');
      setCompleted(false);
      setStartTime('09:00');
      setEndTime('10:00');
      setLocation('');
      setReminderMinutes('');
      setDurationMinutes('');
      setPriority('medium');
      setNotes('');
      setReminderTime('');
    }
  }, [open, editingActivity, defaultDate]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const validate = (): string | null => {
    if (!title.trim()) return 'Please enter a title.';
    if (!date) return 'Please choose a date.';

    if (kind === 'scheduled') {
      if (!startTime || !endTime) {
        return 'Scheduled events require both start and end times.';
      }
      if (endTime <= startTime) {
        return 'End time must be after start time.';
      }
    } else if (durationMinutes.trim()) {
      const parsed = Number(durationMinutes);
      if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1440) {
        return 'Duration must be between 1 and 1440 minutes.';
      }
    }

    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    setIsSubmitting(true);

    try {
      if (editingActivity) {
        if (editingActivity.kind === 'scheduled') {
          await onUpdate(editingActivity.id, {
            title: title.trim(),
            date,
            startTime,
            endTime,
            category,
            location: location.trim() || undefined,
            description: description.trim() || undefined,
            reminderMinutes: reminderMinutes ? Number(reminderMinutes) : undefined,
            completed,
          });
        } else {
          await onUpdate(editingActivity.id, {
            title: title.trim(),
            date,
            category,
            priority,
            estimatedMinutes: durationMinutes.trim()
              ? Math.round(Number(durationMinutes))
              : undefined,
            description: description.trim() || undefined,
            notes: notes.trim() || undefined,
            reminderTime: reminderTime || undefined,
            completed,
          });
        }
      } else if (kind === 'scheduled') {
        await onCreate({
          kind: 'scheduled',
          title: title.trim(),
          date,
          startTime,
          endTime,
          category,
          location: location.trim() || undefined,
          description: description.trim() || undefined,
          reminderMinutes: reminderMinutes ? Number(reminderMinutes) : undefined,
          completed: false,
        });
      } else {
        await onCreate({
          kind: 'flexible',
          title: title.trim(),
          date,
          category,
          priority,
          estimatedMinutes: durationMinutes.trim()
            ? Math.round(Number(durationMinutes))
            : undefined,
          description: description.trim() || undefined,
          notes: notes.trim() || undefined,
          reminderTime: reminderTime || undefined,
          completed: false,
        });
      }

      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save activity.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!editingActivity) return;
    setIsSubmitting(true);
    try {
      await onDelete(editingActivity.id);
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputBase =
    'w-full rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface-muted px-3 py-2 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none transition-colors';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? 'Edit activity' : 'Add activity'}
      onClick={onClose}
    >
      <Card
        elevated
        className="flex max-h-[92vh] w-full max-w-lg flex-col overflow-hidden shadow-[var(--df-shadow-md)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-center justify-between border-b border-border-subtle bg-surface px-5 py-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-[var(--df-radius-sm)] bg-accent-soft text-accent-text">
              {kind === 'scheduled' ? (
                <CalendarClock className="h-4 w-4" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
            </div>
            <div>
              <h2 className="text-sm font-semibold text-ink-primary">
                {isEditing
                  ? kind === 'scheduled'
                    ? 'Edit Scheduled Event'
                    : 'Edit Flexible Task'
                  : 'Add Activity'}
              </h2>
              <p className="text-xs text-ink-muted">
                {kind === 'scheduled'
                  ? 'Fixed time commitment — never automatically rolls over'
                  : 'Date-bound task without a forced start time'}
              </p>
            </div>
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close activity dialog"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
            {/* Activity Type Switcher (create mode only) */}
            {!isEditing && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                  Activity Type
                </label>
                <SegmentedControl<ActivityKind>
                  options={KIND_OPTIONS}
                  value={kind}
                  onChange={(nextKind) => {
                    setKind(nextKind);
                    setError(null);
                  }}
                  ariaLabel="Activity type"
                  fullWidth
                />
              </div>
            )}

            {/* Title */}
            <div>
              <label
                htmlFor="activity-title"
                className="mb-1.5 block text-xs font-semibold text-ink-secondary"
              >
                Title <span className="text-danger">*</span>
              </label>
              <input
                id="activity-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  kind === 'scheduled'
                    ? 'e.g., College, Team Meeting, Badminton'
                    : 'e.g., Python course, Complete assignment, Hair wash'
                }
                className={inputBase}
                autoFocus
                required
              />
            </div>

            {/* Date + Dynamic Time/Duration Row */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="activity-date"
                  className="mb-1.5 block text-xs font-semibold text-ink-secondary"
                >
                  Date <span className="text-danger">*</span>
                </label>
                <input
                  id="activity-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className={cn(inputBase, 'tabular-nums')}
                  required
                />
              </div>

              {kind === 'scheduled' ? (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="activity-start-time"
                      className="mb-1.5 block text-xs font-semibold text-ink-secondary"
                    >
                      Start <span className="text-danger">*</span>
                    </label>
                    <input
                      id="activity-start-time"
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      className={cn(inputBase, 'tabular-nums px-2')}
                      required
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="activity-end-time"
                      className="mb-1.5 block text-xs font-semibold text-ink-secondary"
                    >
                      End <span className="text-danger">*</span>
                    </label>
                    <input
                      id="activity-end-time"
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      className={cn(inputBase, 'tabular-nums px-2')}
                      required
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="activity-duration"
                    className="mb-1.5 block text-xs font-semibold text-ink-secondary"
                  >
                    Optional Duration (min)
                  </label>
                  <input
                    id="activity-duration"
                    type="number"
                    min={1}
                    max={1440}
                    step={1}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    placeholder="e.g., 60 (no start time)"
                    className={cn(inputBase, 'tabular-nums')}
                  />
                </div>
              )}
            </div>

            {/* Flexible Duration Presets */}
            {kind === 'flexible' && (
              <div className="flex flex-wrap items-center gap-1.5 -mt-1.5">
                <span className="text-[11px] text-ink-muted mr-1">Quick estimate:</span>
                {DURATION_PRESETS.map((preset) => {
                  const active = durationMinutes === String(preset.minutes);
                  return (
                    <button
                      key={preset.minutes}
                      type="button"
                      onClick={() =>
                        setDurationMinutes(active ? '' : String(preset.minutes))
                      }
                      className={cn(
                        'rounded-full border px-2.5 py-0.5 text-[11px] font-medium tabular-nums transition-colors cursor-pointer',
                        active
                          ? 'bg-accent-soft border-border-today text-accent-text'
                          : 'bg-surface-muted border-border-subtle text-ink-secondary hover:bg-subtle',
                      )}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            )}

            {/* Category Selector */}
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                Category
              </span>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                {CATEGORY_LIST.map((cat) => {
                  const isSelected = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      aria-pressed={isSelected}
                      className={cn(
                        'flex items-center justify-center gap-1.5 rounded-[var(--df-radius-sm)] border px-2 py-1.5 text-xs font-medium transition-all cursor-pointer',
                        isSelected
                          ? 'shadow-[var(--df-shadow-xs)] ring-1 ring-inset'
                          : 'border-border-subtle bg-surface-muted text-ink-secondary hover:bg-subtle',
                      )}
                      style={
                        isSelected
                          ? {
                              backgroundColor: cat.bgVar,
                              borderColor: cat.borderVar,
                              color: cat.textVar,
                            }
                          : undefined
                      }
                    >
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: cat.dotVar }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{cat.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Kind-Specific Secondary Fields */}
            {kind === 'scheduled' ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="activity-location"
                    className="mb-1.5 block text-xs font-semibold text-ink-secondary"
                  >
                    Location
                  </label>
                  <input
                    id="activity-location"
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g., Main Campus, Court 2"
                    className={inputBase}
                  />
                </div>
                <div>
                  <label
                    htmlFor="activity-reminder-min"
                    className="mb-1.5 block text-xs font-semibold text-ink-secondary"
                  >
                    Reminder
                  </label>
                  <select
                    id="activity-reminder-min"
                    value={reminderMinutes}
                    onChange={(e) => setReminderMinutes(e.target.value)}
                    className={inputBase}
                  >
                    {REMINDER_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                    Priority
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {PRIORITY_LIST.map((item) => {
                      const active = priority === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setPriority(item.id)}
                          aria-pressed={active}
                          className={cn(
                            'rounded-[var(--df-radius-sm)] border py-1.5 text-xs font-medium transition-all cursor-pointer',
                            active
                              ? 'shadow-[var(--df-shadow-xs)] font-semibold'
                              : 'border-border-subtle bg-surface-muted text-ink-secondary hover:bg-subtle',
                          )}
                          style={
                            active
                              ? {
                                  backgroundColor: item.bgVar,
                                  borderColor: item.borderVar,
                                  color: item.colorVar,
                                }
                              : undefined
                          }
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="activity-reminder-time"
                    className="mb-1.5 block text-xs font-semibold text-ink-secondary"
                  >
                    Optional Reminder
                  </label>
                  <input
                    id="activity-reminder-time"
                    type="time"
                    value={reminderTime}
                    onChange={(e) => setReminderTime(e.target.value)}
                    className={cn(inputBase, 'tabular-nums')}
                  />
                </div>
              </div>
            )}

            {/* Description */}
            <div>
              <label
                htmlFor="activity-description"
                className="mb-1.5 block text-xs font-semibold text-ink-secondary"
              >
                Description
              </label>
              <input
                id="activity-description"
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Brief summary or context (optional)"
                className={inputBase}
              />
            </div>

            {/* Additional Task Notes (Flexible Task) */}
            {kind === 'flexible' && (
              <div>
                <label
                  htmlFor="activity-notes"
                  className="mb-1.5 block text-xs font-semibold text-ink-secondary"
                >
                  Task Notes
                </label>
                <textarea
                  id="activity-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Checklist ideas, links, or progress notes..."
                  className={cn(inputBase, 'resize-y')}
                />
              </div>
            )}

            {/* Completion Status (Edit Mode) */}
            {isEditing && (
              <label className="flex items-center gap-2.5 rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface-muted px-3 py-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={completed}
                  onChange={(e) => setCompleted(e.target.checked)}
                  className="h-4 w-4 rounded accent-[var(--df-accent)] cursor-pointer"
                />
                <span className="text-sm font-medium text-ink-primary">
                  Mark as completed
                </span>
              </label>
            )}

            {/* Inline Error */}
            {error && (
              <div
                role="alert"
                className="rounded-[var(--df-radius-sm)] border border-danger-border bg-danger-soft px-3 py-2 text-xs font-medium text-danger"
              >
                {error}
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle bg-surface px-5 py-3.5 shrink-0">
            <div>
              {isEditing && !confirmingDelete && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmingDelete(true)}
                  disabled={isSubmitting}
                  className="text-danger hover:bg-danger-soft hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </Button>
              )}

              {isEditing && confirmingDelete && (
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleConfirmDelete}
                    disabled={isSubmitting}
                    className="border-danger-border bg-danger-soft text-danger hover:bg-danger-soft"
                  >
                    Confirm delete
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmingDelete(false)}
                    disabled={isSubmitting}
                  >
                    Keep
                  </Button>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={onClose}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button type="submit" variant="primary" size="sm" disabled={isSubmitting}>
                {isEditing ? 'Save Changes' : 'Save Activity'}
              </Button>
            </div>
          </div>
        </form>
      </Card>
    </div>
  );
}
