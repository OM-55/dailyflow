import { useEffect, useRef, useState } from 'react';
import { getDay, parseISO } from 'date-fns';
import {
  Ban,
  Bell,
  CalendarClock,
  CheckCircle2,
  Moon,
  Repeat,
  SkipForward,
  Trash2,
  X,
} from 'lucide-react';
import { Button, Card, SegmentedControl } from '@/components/ui';
import {
  DEFAULT_SCHEDULED_DURATION_MINUTES,
  addDaysISO,
  addMinutesToTime,
  computeEventDurationMinutes,
  formatScheduledTimeRange,
  isOvernightScheduledEvent,
  timeToMinutes,
} from '@/features/calendar/timeUtils';
import { formatDuration, getColorPalette } from '@/lib/categories';
import { cn } from '@/lib/cn';
import { PRIORITY_LIST } from '@/lib/priorities';
import type {
  Activity,
  ActivityKind,
  CategoryId,
  CreateActivityInput,
  ISODateString,
  RecurrenceEditScope,
  RecurringTaskSeries,
  TaskPriority,
  UpdateActivityInput,
  UpdateRecurringSeriesInput,
  Weekday,
} from '@/types/activity';
import type { Category } from '@/types/category';
import {
  FLEXIBLE_REMINDER_PRESETS,
  SNOOZE_OPTIONS,
  type SnoozeMinutes,
} from '@/types/notification';
import {
  WEEKDAY_OPTIONS,
  formatRecurrenceSummary,
  normalizeWeekdays,
} from './recurrenceLogic';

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
  { label: 'No reminder', value: '' },
  { label: 'At event time', value: '0' },
  { label: '5 minutes before', value: '5' },
  { label: '10 minutes before', value: '10' },
  { label: '15 minutes before', value: '15' },
  { label: '30 minutes before', value: '30' },
  { label: '1 hour before', value: '60' },
  { label: 'Custom reminder time', value: 'custom' },
];

const WEEKDAY_QUICK_SETS: Array<{ label: string; days: Weekday[] }> = [
  { label: 'Every day', days: [1, 2, 3, 4, 5, 6, 0] },
  { label: 'Weekdays', days: [1, 2, 3, 4, 5] },
  { label: 'Weekends', days: [6, 0] },
];

export interface ActivityModalProps {
  open: boolean;
  defaultDate: ISODateString;
  todayIso: ISODateString;
  categories: readonly Category[];
  defaultScheduledReminderMinutes?: number | null;
  defaultFlexibleReminderTime?: string | null;
  editingActivity: Activity | null;
  editingSeries?: RecurringTaskSeries | null;
  onCreate: (input: CreateActivityInput) => Promise<unknown>;
  onUpdate: (id: string, patch: UpdateActivityInput) => Promise<unknown>;
  onDelete: (id: string) => Promise<void>;
  onSnoozeActivity?: (activity: Activity, minutes: SnoozeMinutes) => Promise<void>;
  onUpdateSeries: (
    seriesId: string,
    patch: UpdateRecurringSeriesInput,
    scope: 'future_occurrences' | 'all_incomplete',
    fromDate: ISODateString,
  ) => Promise<void>;
  onSkipOccurrence: (taskId: string) => Promise<void>;
  onStopSeries: (
    seriesId: string,
    deleteFutureIncomplete: boolean,
    fromDate: ISODateString,
  ) => Promise<void>;
  onDeleteSeries: (
    seriesId: string,
    deleteFutureIncomplete: boolean,
    fromDate: ISODateString,
  ) => Promise<void>;
  onClose: () => void;
}

export function ActivityModal({
  open,
  defaultDate,
  todayIso,
  categories,
  defaultScheduledReminderMinutes = 15,
  defaultFlexibleReminderTime = null,
  editingActivity,
  editingSeries,
  onCreate,
  onUpdate,
  onDelete,
  onSnoozeActivity,
  onUpdateSeries,
  onSkipOccurrence,
  onStopSeries,
  onDeleteSeries,
  onClose,
}: ActivityModalProps) {
  const isEditing = Boolean(editingActivity);
  const isEditingRecurringOccurrence = Boolean(
    editingActivity &&
      editingActivity.kind === 'flexible' &&
      editingActivity.recurrenceSeriesId &&
      editingSeries,
  );

  const [kind, setKind] = useState<ActivityKind>('flexible');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [category, setCategory] = useState<CategoryId>('study');
  const [description, setDescription] = useState('');
  const [completed, setCompleted] = useState(false);

  // Scheduled Event fields
  const [startTime, setStartTime] = useState('09:00');
  const [endTime, setEndTime] = useState('10:00');
  const [trackedDurationMin, setTrackedDurationMin] = useState(
    DEFAULT_SCHEDULED_DURATION_MINUTES,
  );
  const [nextDayStatus, setNextDayStatus] = useState<
    'same_day' | 'pending_confirm' | 'confirmed_next_day'
  >('same_day');
  const [location, setLocation] = useState('');
  const [reminderMinutes, setReminderMinutes] = useState('');
  const [scheduledReminderTime, setScheduledReminderTime] = useState('');
  const [snoozeFeedback, setSnoozeFeedback] = useState<string | null>(null);
  const endTimeInputRef = useRef<HTMLInputElement | null>(null);

  // Flexible Task fields
  const [durationMinutes, setDurationMinutes] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('medium');
  const [notes, setNotes] = useState('');
  const [reminderTime, setReminderTime] = useState('');

  // Optional Recurrence fields (Flexible Tasks only — OFF by default)
  const [repeatEnabled, setRepeatEnabled] = useState(false);
  const [weekdays, setWeekdays] = useState<Weekday[]>([]);
  const [recurrenceStartDate, setRecurrenceStartDate] = useState(defaultDate);
  const [recurrenceEndDate, setRecurrenceEndDate] = useState('');
  const [editScope, setEditScope] = useState<RecurrenceEditScope>('this_occurrence');

  const [error, setError] = useState<string | null>(null);
  const [confirmMode, setConfirmMode] = useState<
    null | 'delete_single' | 'stop_series' | 'delete_series'
  >(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;

    setError(null);
    setConfirmMode(null);
    setSnoozeFeedback(null);
    setIsSubmitting(false);
    setEditScope('this_occurrence');

    if (editingActivity) {
      setKind(editingActivity.kind);
      setTitle(editingActivity.title);
      setDate(editingActivity.date);
      setCategory(editingActivity.category);
      setDescription(editingActivity.description ?? '');
      setCompleted(editingActivity.completed);

      if (editingActivity.kind === 'scheduled') {
        const overnight = isOvernightScheduledEvent(editingActivity);
        setStartTime(editingActivity.startTime);
        setEndTime(editingActivity.endTime);
        setNextDayStatus(overnight ? 'confirmed_next_day' : 'same_day');
        setTrackedDurationMin(
          computeEventDurationMinutes(
            editingActivity.startTime,
            editingActivity.endTime,
            overnight,
          ),
        );
        setLocation(editingActivity.location ?? '');
        if (editingActivity.reminderTime) {
          setReminderMinutes('custom');
          setScheduledReminderTime(editingActivity.reminderTime);
        } else if (editingActivity.reminderMinutes !== undefined) {
          setReminderMinutes(String(editingActivity.reminderMinutes));
          setScheduledReminderTime('');
        } else {
          setReminderMinutes('');
          setScheduledReminderTime('');
        }
        setDurationMinutes('');
        setPriority('medium');
        setNotes('');
        setReminderTime('');
        setRepeatEnabled(false);
        setWeekdays([]);
        setRecurrenceStartDate(editingActivity.date);
        setRecurrenceEndDate('');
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
        setTrackedDurationMin(DEFAULT_SCHEDULED_DURATION_MINUTES);
        setNextDayStatus('same_day');
        setLocation('');
        setReminderMinutes('');
        setScheduledReminderTime('');

        if (editingSeries) {
          setRepeatEnabled(true);
          setWeekdays(editingSeries.weekdays);
          setRecurrenceStartDate(editingSeries.startDate);
          setRecurrenceEndDate(editingSeries.endDate ?? '');
        } else {
          setRepeatEnabled(false);
          setWeekdays([]);
          setRecurrenceStartDate(editingActivity.date);
          setRecurrenceEndDate('');
        }
      }
    } else {
      setKind('flexible');
      setTitle('');
      setDate(defaultDate);
      setCategory(categories[0]?.slug ?? 'study');
      setDescription('');
      setCompleted(false);
      setStartTime('09:00');
      setEndTime('10:00');
      setTrackedDurationMin(DEFAULT_SCHEDULED_DURATION_MINUTES);
      setNextDayStatus('same_day');
      setLocation('');
      setReminderMinutes(
        defaultScheduledReminderMinutes !== null &&
          defaultScheduledReminderMinutes !== undefined
          ? String(defaultScheduledReminderMinutes)
          : '',
      );
      setScheduledReminderTime('');
      setDurationMinutes('');
      setPriority('medium');
      setNotes('');
      setReminderTime(defaultFlexibleReminderTime ?? '');
      setRepeatEnabled(false);
      setWeekdays([]);
      setRecurrenceStartDate(defaultDate);
      setRecurrenceEndDate('');
    }
  }, [
    open,
    editingActivity,
    editingSeries,
    defaultDate,
    categories,
    defaultScheduledReminderMinutes,
    defaultFlexibleReminderTime,
  ]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const toggleWeekday = (day: Weekday) => {
    setWeekdays((prev) =>
      prev.includes(day)
        ? prev.filter((d) => d !== day)
        : normalizeWeekdays([...prev, day]),
    );
  };

  const handleToggleRepeat = () => {
    setRepeatEnabled((prev) => {
      const next = !prev;
      if (next) {
        if (weekdays.length === 0 && date) {
          const dayOfWeek = getDay(parseISO(date)) as Weekday;
          setWeekdays([dayOfWeek]);
        }
        if (!recurrenceStartDate) {
          setRecurrenceStartDate(date || defaultDate);
        }
      }
      return next;
    });
    setError(null);
  };

  const handleStartTimeChange = (nextStart: string) => {
    setStartTime(nextStart);
    setError(null);

    if (!nextStart) return;

    const adjusted = addMinutesToTime(nextStart, trackedDurationMin);
    if (!adjusted) return;

    setEndTime(adjusted.endTime);
    if (adjusted.crossesMidnight || adjusted.endTime <= nextStart) {
      setNextDayStatus((prev) =>
        prev === 'confirmed_next_day' ? 'confirmed_next_day' : 'pending_confirm',
      );
    } else {
      setNextDayStatus('same_day');
    }
  };

  const handleEndTimeChange = (nextEnd: string) => {
    setEndTime(nextEnd);
    setError(null);

    if (!nextEnd || !startTime) return;

    const startMin = timeToMinutes(startTime);
    const endMin = timeToMinutes(nextEnd);
    if (startMin === null || endMin === null) return;

    if (endMin > startMin) {
      setNextDayStatus('same_day');
      setTrackedDurationMin(endMin - startMin);
    } else {
      setNextDayStatus((prev) => {
        if (prev === 'confirmed_next_day') {
          setTrackedDurationMin(computeEventDurationMinutes(startTime, nextEnd, true));
          return 'confirmed_next_day';
        }
        return 'pending_confirm';
      });
    }
  };

  const handleConfirmNextDay = () => {
    setNextDayStatus('confirmed_next_day');
    setTrackedDurationMin(computeEventDurationMinutes(startTime, endTime, true));
    setError(null);
  };

  const handleDeclineNextDay = () => {
    setNextDayStatus('pending_confirm');
    setError('Please choose an end time after the start time, or confirm next day.');
    endTimeInputRef.current?.focus();
  };

  const validate = (): string | null => {
    if (!title.trim()) return 'Please enter a title.';
    if (!date) return 'Please choose a date.';

    if (kind === 'scheduled') {
      if (!startTime || !endTime) {
        return 'Scheduled events require both start and end times.';
      }
      if (endTime <= startTime && nextDayStatus !== 'confirmed_next_day') {
        setNextDayStatus('pending_confirm');
        return 'Confirm whether this event ends the next day or update the end time.';
      }
      if (reminderMinutes === 'custom' && !scheduledReminderTime) {
        return 'Please select a custom reminder time or choose a preset.';
      }
    } else {
      if (durationMinutes.trim()) {
        const parsed = Number(durationMinutes);
        if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1440) {
          return 'Duration must be between 1 and 1440 minutes.';
        }
      }

      const editingSeriesSchedule =
        (!isEditing && repeatEnabled) ||
        (isEditingRecurringOccurrence && editScope !== 'this_occurrence');

      if (editingSeriesSchedule) {
        if (weekdays.length === 0) {
          return 'Select at least one day of the week for a recurring task.';
        }
        const effectiveStart = recurrenceStartDate || date;
        if (recurrenceEndDate && recurrenceEndDate < effectiveStart) {
          return 'Recurrence end date must be on or after the start date.';
        }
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
      const parsedDuration = durationMinutes.trim()
        ? Math.round(Number(durationMinutes))
        : undefined;

      if (editingActivity) {
        if (editingActivity.kind === 'scheduled') {
          const isOvernight = endTime <= startTime && nextDayStatus === 'confirmed_next_day';
          const resolvedEndDate = isOvernight ? addDaysISO(date, 1) : date;
          const isCustomReminder = reminderMinutes === 'custom';
          await onUpdate(editingActivity.id, {
            title: title.trim(),
            date,
            endDate: resolvedEndDate,
            startTime,
            endTime,
            category,
            location: location.trim() || undefined,
            description: description.trim() || undefined,
            reminderMinutes:
              !isCustomReminder && reminderMinutes !== ''
                ? Number(reminderMinutes)
                : undefined,
            reminderTime: isCustomReminder ? scheduledReminderTime || undefined : undefined,
            completed,
          });
        } else if (
          isEditingRecurringOccurrence &&
          editingSeries &&
          editScope !== 'this_occurrence'
        ) {
          await onUpdateSeries(
            editingSeries.id,
            {
              title: title.trim(),
              category,
              priority,
              estimatedMinutes: parsedDuration,
              description: description.trim() || undefined,
              notes: notes.trim() || undefined,
              reminderTime: reminderTime || undefined,
              weekdays: normalizeWeekdays(weekdays),
              startDate: recurrenceStartDate || editingSeries.startDate,
              endDate: recurrenceEndDate || null,
            },
            editScope,
            editingActivity.date >= todayIso ? editingActivity.date : todayIso,
          );
        } else {
          await onUpdate(editingActivity.id, {
            title: title.trim(),
            date,
            category,
            priority,
            estimatedMinutes: parsedDuration,
            description: description.trim() || undefined,
            notes: notes.trim() || undefined,
            reminderTime: reminderTime || undefined,
            completed,
            ...(isEditingRecurringOccurrence ? { recurrenceCustomized: true } : {}),
          });
        }
      } else if (kind === 'scheduled') {
        const isOvernight = endTime <= startTime && nextDayStatus === 'confirmed_next_day';
        const resolvedEndDate = isOvernight ? addDaysISO(date, 1) : date;
        const isCustomReminder = reminderMinutes === 'custom';
        await onCreate({
          kind: 'scheduled',
          title: title.trim(),
          date,
          endDate: resolvedEndDate,
          startTime,
          endTime,
          category,
          location: location.trim() || undefined,
          description: description.trim() || undefined,
          reminderMinutes:
            !isCustomReminder && reminderMinutes !== ''
              ? Number(reminderMinutes)
              : undefined,
          reminderTime: isCustomReminder ? scheduledReminderTime || undefined : undefined,
          completed: false,
        });
      } else {
        await onCreate({
          kind: 'flexible',
          title: title.trim(),
          date,
          category,
          priority,
          estimatedMinutes: parsedDuration,
          description: description.trim() || undefined,
          notes: notes.trim() || undefined,
          reminderTime: reminderTime || undefined,
          completed: false,
          ...(repeatEnabled
            ? {
                recurrence: {
                  weekdays: normalizeWeekdays(weekdays),
                  startDate: recurrenceStartDate || date,
                  endDate: recurrenceEndDate || undefined,
                },
              }
            : {}),
        });
      }

      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save activity.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDeleteSingle = async () => {
    if (!editingActivity) return;
    setIsSubmitting(true);
    try {
      await onDelete(editingActivity.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete activity.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSkip = async () => {
    if (!editingActivity) return;
    setIsSubmitting(true);
    try {
      await onSkipOccurrence(editingActivity.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to skip occurrence.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStopOrDeleteSeries = async (mode: 'stop' | 'delete') => {
    if (!editingSeries || !editingActivity) return;
    setIsSubmitting(true);
    try {
      // Remove all unstarted future incomplete occurrences from today onward
      // (while preserving all completed occurrences and past history).
      const fromDate = todayIso;
      if (mode === 'stop') {
        await onStopSeries(editingSeries.id, true, fromDate);
      } else {
        await onDeleteSeries(editingSeries.id, true, fromDate);
      }
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update recurring series.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const showSeriesScheduleEditor =
    (!isEditing && kind === 'flexible' && repeatEnabled) ||
    (isEditingRecurringOccurrence && editScope !== 'this_occurrence');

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
                    : isEditingRecurringOccurrence
                      ? 'Edit Recurring Flexible Task'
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

            {/* Recurring Occurrence Scope Selector (when editing a recurring occurrence) */}
            {isEditingRecurringOccurrence && editingSeries && (
              <div
                data-testid="recurring-scope-panel"
                className="rounded-[var(--df-radius-sm)] border border-border-today bg-accent-soft/50 p-3 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent-text">
                    <Repeat className="h-3.5 w-3.5" />
                    <span>Repeats {formatRecurrenceSummary(editingSeries.weekdays)}</span>
                  </span>
                  {!editingSeries.isActive && (
                    <span className="text-[11px] font-medium text-ink-muted">
                      Series stopped
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3">
                  {(
                    [
                      { id: 'this_occurrence', label: 'This occurrence only' },
                      { id: 'future_occurrences', label: 'Future occurrences' },
                      { id: 'all_incomplete', label: 'All incomplete' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setEditScope(opt.id)}
                      aria-pressed={editScope === opt.id}
                      className={cn(
                        'rounded-[6px] border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer text-center',
                        editScope === opt.id
                          ? 'bg-surface border-accent text-accent-text font-semibold shadow-[var(--df-shadow-xs)]'
                          : 'bg-surface/60 border-border-subtle text-ink-secondary hover:bg-surface',
                      )}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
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
                    : 'e.g., Python Practice, Gym, Hair Wash'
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
                  {!isEditing && repeatEnabled ? 'Reference Date' : 'Date'}{' '}
                  <span className="text-danger">*</span>
                </label>
                <input
                  id="activity-date"
                  type="date"
                  value={date}
                  disabled={isEditingRecurringOccurrence && editScope !== 'this_occurrence'}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    setDate(nextDate);
                    if (!isEditing) {
                      setRecurrenceStartDate(nextDate);
                    }
                  }}
                  className={cn(inputBase, 'tabular-nums disabled:opacity-60')}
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
                      onChange={(e) => handleStartTimeChange(e.target.value)}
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
                      ref={endTimeInputRef}
                      id="activity-end-time"
                      type="time"
                      value={endTime}
                      onChange={(e) => handleEndTimeChange(e.target.value)}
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

            {/* Overnight Scheduled Event Confirmation / Summary */}
            {kind === 'scheduled' && startTime && endTime && endTime <= startTime && date && (
              nextDayStatus === 'confirmed_next_day' ? (
                <div
                  data-testid="overnight-confirmed-banner"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--df-radius-sm)] border border-border-today bg-accent-soft/60 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 text-accent-text font-medium">
                    <Moon className="h-3.5 w-3.5 shrink-0" />
                    <span className="tabular-nums">
                      {formatScheduledTimeRange(
                        date,
                        startTime,
                        endTime,
                        addDaysISO(date, 1),
                      )}
                      {(() => {
                        const dur = formatDuration(
                          computeEventDurationMinutes(startTime, endTime, true),
                        );
                        return dur ? ` · ${dur}` : '';
                      })()}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleDeclineNextDay}
                    className="text-[11px] font-semibold text-ink-secondary underline-offset-2 hover:text-ink-primary hover:underline cursor-pointer"
                  >
                    Change time
                  </button>
                </div>
              ) : (
                <div
                  data-testid="overnight-confirm-prompt"
                  role="region"
                  aria-label="Confirm overnight event"
                  className="rounded-[var(--df-radius-sm)] border border-warning-border bg-warning-soft px-3.5 py-3 space-y-2.5"
                >
                  <div className="flex items-start gap-2">
                    <Moon className="h-4 w-4 shrink-0 text-warning mt-0.5" />
                    <div className="space-y-0.5">
                      <p className="text-xs font-semibold text-ink-primary">
                        Does this event end the next day?
                      </p>
                      <p className="text-[11px] text-ink-secondary tabular-nums">
                        {formatScheduledTimeRange(
                          date,
                          startTime,
                          endTime,
                          addDaysISO(date, 1),
                        )}
                        {(() => {
                          const dur = formatDuration(
                            computeEventDurationMinutes(startTime, endTime, true),
                          );
                          return dur ? ` (${dur})` : '';
                        })()}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      data-testid="overnight-confirm-yes"
                      onClick={handleConfirmNextDay}
                    >
                      Yes, next day
                    </Button>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      data-testid="overnight-confirm-no"
                      onClick={handleDeclineNextDay}
                    >
                      No, change the time
                    </Button>
                  </div>
                </div>
              )
            )}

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

            {/* Optional Repeat Toggle (Flexible Task Creation Only) */}
            {!isEditing && kind === 'flexible' && (
              <div className="rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface-muted p-3 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Repeat className="h-4 w-4 text-accent" />
                    <div>
                      <p className="text-xs font-semibold text-ink-primary">
                        Repeat (Optional)
                      </p>
                      <p className="text-[11px] text-ink-muted">
                        {repeatEnabled
                          ? `Repeats: ${formatRecurrenceSummary(weekdays)}`
                          : 'One-time flexible task'}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={repeatEnabled}
                    aria-label="Enable recurring task"
                    data-testid="repeat-toggle"
                    onClick={handleToggleRepeat}
                    className={cn(
                      'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer',
                      repeatEnabled
                        ? 'bg-accent border-accent'
                        : 'bg-subtle border-border-strong',
                    )}
                  >
                    <span
                      className={cn(
                        'inline-block h-4.5 w-4.5 rounded-full bg-white shadow transition-transform',
                        repeatEnabled ? 'translate-x-5.5' : 'translate-x-0.5',
                      )}
                    />
                  </button>
                </div>
              </div>
            )}

            {/* Recurrence Weekday & Bounds Editor */}
            {showSeriesScheduleEditor && (
              <div
                data-testid="recurrence-editor"
                className="rounded-[var(--df-radius-sm)] border border-border-today/70 bg-surface-muted p-3.5 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink-secondary">
                    Repeat on days <span className="text-danger">*</span>
                  </span>
                  <div className="flex items-center gap-1">
                    {WEEKDAY_QUICK_SETS.map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setWeekdays(normalizeWeekdays(preset.days))}
                        className="rounded-full border border-border-subtle bg-surface px-2 py-0.5 text-[10px] font-medium text-ink-secondary hover:bg-subtle hover:text-ink-primary transition-colors cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 7-Day Custom Combination Selector */}
                <div
                  className="grid grid-cols-7 gap-1.5"
                  role="group"
                  aria-label="Repeat weekdays"
                >
                  {WEEKDAY_OPTIONS.map((day) => {
                    const selected = weekdays.includes(day.value);
                    return (
                      <button
                        key={day.value}
                        type="button"
                        onClick={() => toggleWeekday(day.value)}
                        aria-pressed={selected}
                        aria-label={day.label}
                        data-testid={`weekday-${day.shortLabel.toLowerCase()}`}
                        className={cn(
                          'flex flex-col items-center justify-center rounded-[var(--df-radius-sm)] border py-2 text-xs font-semibold transition-all cursor-pointer',
                          selected
                            ? 'bg-accent border-accent text-ink-inverse shadow-[var(--df-shadow-xs)]'
                            : 'bg-surface border-border-subtle text-ink-secondary hover:bg-subtle hover:text-ink-primary',
                        )}
                      >
                        <span>{day.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Optional Start & End Dates */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 pt-1">
                  <div>
                    <label
                      htmlFor="recurrence-start"
                      className="mb-1 block text-[11px] font-semibold text-ink-secondary"
                    >
                      Start date (optional)
                    </label>
                    <input
                      id="recurrence-start"
                      type="date"
                      value={recurrenceStartDate}
                      onChange={(e) => setRecurrenceStartDate(e.target.value)}
                      className={cn(inputBase, 'py-1.5 text-xs tabular-nums')}
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="recurrence-end"
                      className="mb-1 block text-[11px] font-semibold text-ink-secondary"
                    >
                      End date (optional)
                    </label>
                    <input
                      id="recurrence-end"
                      type="date"
                      value={recurrenceEndDate}
                      min={recurrenceStartDate || undefined}
                      onChange={(e) => setRecurrenceEndDate(e.target.value)}
                      className={cn(inputBase, 'py-1.5 text-xs tabular-nums')}
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Dynamic Category Selector (Default + User Custom Categories) */}
            <div>
              <span className="mb-1.5 block text-xs font-semibold text-ink-secondary">
                Category
              </span>
              <div className="flex flex-wrap gap-1.5">
                {categories.map((cat) => {
                  const palette = getColorPalette(cat.colorToken);
                  const isSelected = category === cat.slug;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.slug)}
                      aria-pressed={isSelected}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-[var(--df-radius-sm)] border px-2.5 py-1.5 text-xs font-medium transition-all cursor-pointer',
                        isSelected
                          ? 'shadow-[var(--df-shadow-xs)] ring-1 ring-inset'
                          : 'border-border-subtle bg-surface-muted text-ink-secondary hover:bg-subtle',
                      )}
                      style={
                        isSelected
                          ? {
                              backgroundColor: palette.bgVar,
                              borderColor: palette.borderVar,
                              color: palette.textVar,
                            }
                          : undefined
                      }
                    >
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: palette.dotVar }}
                        aria-hidden="true"
                      />
                      <span>{cat.label}</span>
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
                    data-testid="scheduled-reminder-select"
                    value={reminderMinutes}
                    onChange={(e) => {
                      const val = e.target.value;
                      setReminderMinutes(val);
                      if (val === 'custom' && !scheduledReminderTime) {
                        setScheduledReminderTime(startTime || '09:00');
                      } else if (val !== 'custom') {
                        setScheduledReminderTime('');
                      }
                    }}
                    className={inputBase}
                  >
                    {REMINDER_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  {reminderMinutes === 'custom' && (
                    <div className="mt-2">
                      <label
                        htmlFor="activity-custom-reminder-time"
                        className="mb-1 block text-[11px] font-medium text-ink-muted"
                      >
                        Custom reminder time
                      </label>
                      <input
                        id="activity-custom-reminder-time"
                        data-testid="scheduled-custom-reminder-input"
                        type="time"
                        value={scheduledReminderTime}
                        onChange={(e) => setScheduledReminderTime(e.target.value)}
                        className={cn(inputBase, 'tabular-nums py-1.5 text-xs')}
                        required
                      />
                    </div>
                  )}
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
                  <div className="flex items-center gap-1.5">
                    <input
                      id="activity-reminder-time"
                      data-testid="flexible-reminder-time-input"
                      type="time"
                      value={reminderTime}
                      onChange={(e) => setReminderTime(e.target.value)}
                      className={cn(inputBase, 'tabular-nums')}
                    />
                    {reminderTime && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setReminderTime('')}
                        aria-label="Clear flexible task reminder"
                        className="shrink-0 px-2"
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    {FLEXIBLE_REMINDER_PRESETS.map((preset) => {
                      const active = reminderTime === preset.time;
                      return (
                        <button
                          key={preset.time}
                          type="button"
                          onClick={() => setReminderTime(active ? '' : preset.time)}
                          className={cn(
                            'rounded-full border px-2 py-0.5 text-[10px] font-medium tabular-nums transition-colors cursor-pointer',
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

            {/* Completion Status (Edit Mode — single occurrence only) */}
            {isEditing && (!isEditingRecurringOccurrence || editScope === 'this_occurrence') && (
              <div className="space-y-2.5">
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

                {editingActivity && !completed && onSnoozeActivity && (
                  <div
                    data-testid="modal-snooze-panel"
                    className="rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface-muted px-3 py-2.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary">
                        <Bell className="h-3.5 w-3.5 text-accent" />
                        <span>Snooze reminder</span>
                      </span>
                      {snoozeFeedback && (
                        <span className="text-[11px] font-medium text-accent-text">
                          {snoozeFeedback}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {SNOOZE_OPTIONS.map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          data-testid={`modal-snooze-${mins}`}
                          disabled={isSubmitting}
                          onClick={async () => {
                            try {
                              await onSnoozeActivity(editingActivity, mins);
                              setSnoozeFeedback(
                                `Snoozed for ${mins === 60 ? '1 hour' : `${mins} minutes`}`,
                              );
                            } catch (err) {
                              setError(
                                err instanceof Error ? err.message : 'Unable to snooze reminder.',
                              );
                            }
                          }}
                          className="rounded-full border border-border-subtle bg-surface px-2.5 py-1 text-xs font-medium text-ink-primary hover:border-accent hover:text-accent-text transition-colors cursor-pointer"
                        >
                          {mins === 60 ? '1 hour' : `${mins} min`}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Recurring Occurrence Quick Actions (Skip / Stop / Delete Series) */}
            {isEditingRecurringOccurrence && editingSeries && (
              <div className="rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface-muted p-3 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Recurring Actions
                </p>
                {confirmMode === 'stop_series' ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-ink-primary font-medium">
                      Stop future repeats? Past & completed tasks stay preserved.
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={isSubmitting}
                        onClick={() => void handleStopOrDeleteSeries('stop')}
                        className="border-warning-border bg-warning-soft text-warning"
                      >
                        Confirm Stop
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmMode(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : confirmMode === 'delete_series' ? (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="text-danger font-medium">
                      Delete recurring series and future incomplete occurrences?
                    </span>
                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={isSubmitting}
                        onClick={() => void handleStopOrDeleteSeries('delete')}
                        className="border-danger-border bg-danger-soft text-danger"
                      >
                        Confirm Delete Series
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmMode(null)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={isSubmitting}
                      onClick={() => void handleSkip()}
                    >
                      <SkipForward className="h-3.5 w-3.5" />
                      <span>Skip this occurrence</span>
                    </Button>
                    {editingSeries.isActive && (
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={isSubmitting}
                        onClick={() => setConfirmMode('stop_series')}
                      >
                        <Ban className="h-3.5 w-3.5" />
                        <span>Stop series</span>
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isSubmitting}
                      onClick={() => setConfirmMode('delete_series')}
                      className="text-danger hover:bg-danger-soft hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Delete series</span>
                    </Button>
                  </div>
                )}
              </div>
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
              {isEditing && !isEditingRecurringOccurrence && confirmMode !== 'delete_single' && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setConfirmMode('delete_single')}
                  disabled={isSubmitting}
                  className="text-danger hover:bg-danger-soft hover:text-danger"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </Button>
              )}

              {isEditing && confirmMode === 'delete_single' && (
                <div className="flex items-center gap-1.5">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => void handleConfirmDeleteSingle()}
                    disabled={isSubmitting}
                    className="border-danger-border bg-danger-soft text-danger hover:bg-danger-soft"
                  >
                    Confirm delete
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setConfirmMode(null)}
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
                {isEditing
                  ? isEditingRecurringOccurrence && editScope !== 'this_occurrence'
                    ? 'Save Series'
                    : 'Save Changes'
                  : repeatEnabled
                    ? 'Save Recurring Task'
                    : 'Save Activity'}
              </Button>
            </div>
          </div>
        </form>
      </Card>
    </div>
  );
}
