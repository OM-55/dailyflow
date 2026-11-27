import { format, parseISO } from 'date-fns';
import {
  AlignLeft,
  Bell,
  Check,
  Clock,
  CornerDownRight,
  MapPin,
  Repeat,
  StickyNote,
} from 'lucide-react';
import {
  formatScheduledTimeRange,
  isOvernightScheduledEvent,
} from '@/features/calendar/timeUtils';
import { formatScheduledReminderSummary } from '@/features/notifications/reminderLogic';
import { formatDuration, resolveCategoryDisplay } from '@/lib/categories';
import { cn } from '@/lib/cn';
import { PRIORITIES } from '@/lib/priorities';
import type { FlexibleTask, ScheduledEvent } from '@/types/activity';
import type { Category } from '@/types/category';

interface ScheduledEventItemProps {
  event: ScheduledEvent;
  categories?: readonly Category[];
  compact?: boolean;
  onSelect: (event: ScheduledEvent) => void;
  onToggleComplete: (event: ScheduledEvent) => void;
}

/**
 * Single-card representation of a fixed-time Scheduled Event.
 * Never expanded into hourly timeline slots regardless of duration.
 */
export function ScheduledEventItem({
  event,
  categories,
  compact = false,
  onSelect,
  onToggleComplete,
}: ScheduledEventItemProps) {
  const cat = resolveCategoryDisplay(event.category, categories);
  const overnight = isOvernightScheduledEvent(event);
  const timeRangeLabel = formatScheduledTimeRange(
    event.date,
    event.startTime,
    event.endTime,
    event.endDate,
  );

  return (
    <article
      data-testid="scheduled-event-card"
      data-activity-id={event.id}
      data-overnight={overnight ? 'true' : 'false'}
      role="button"
      tabIndex={0}
      onClick={() => onSelect(event)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelect(event);
        }
      }}
      className={cn(
        'group relative overflow-hidden rounded-[var(--df-radius-sm)] border shadow-[var(--df-shadow-xs)] transition-all duration-150 cursor-pointer text-left',
        'hover:shadow-[var(--df-shadow-sm)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent',
        compact ? 'px-2.5 py-2' : 'px-3 py-2.5',
        event.completed && 'opacity-70',
      )}
      style={{
        backgroundColor: cat.bgVar,
        borderColor: cat.borderVar,
      }}
    >
      <span
        aria-hidden="true"
        className="absolute inset-y-0 left-0 w-1"
        style={{ backgroundColor: cat.dotVar }}
      />

      <div className="pl-1.5 flex items-center justify-between gap-2 min-w-0">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              data-testid="scheduled-event-time"
              className={cn(
                'tabular-nums text-[11px] font-semibold tracking-tight',
                overnight ? 'leading-tight break-words' : 'truncate',
              )}
              style={{ color: cat.textVar }}
            >
              {timeRangeLabel}
            </span>
            {(event.reminderMinutes !== undefined || Boolean(event.reminderTime)) && (
              <Bell
                className="h-3 w-3 shrink-0 opacity-75"
                style={{ color: cat.textVar }}
                aria-label={formatScheduledReminderSummary(
                  event.reminderMinutes,
                  event.reminderTime,
                )}
              />
            )}
          </div>

          <p
            className={cn(
              'font-semibold text-ink-primary leading-snug break-words',
              compact ? 'text-xs' : 'text-sm',
              event.completed && 'line-through text-ink-secondary',
            )}
          >
            {event.title}
          </p>

          {(event.location || event.description) && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 pt-0.5">
              {event.location && (
                <span className="inline-flex items-center gap-1 text-[11px] text-ink-secondary min-w-0 max-w-full">
                  <MapPin className="h-3 w-3 shrink-0 opacity-75" />
                  <span className="truncate">{event.location}</span>
                </span>
              )}
              {event.description && !compact && (
                <span
                  className="inline-flex items-center gap-1 text-[11px] text-ink-muted"
                  title={event.description}
                >
                  <AlignLeft className="h-3 w-3 shrink-0" />
                  <span>Details</span>
                </span>
              )}
            </div>
          )}
        </div>

        <button
          type="button"
          data-testid="scheduled-complete-toggle"
          onClick={(e) => {
            e.stopPropagation();
            onToggleComplete(event);
          }}
          aria-pressed={event.completed}
          aria-label={
            event.completed
              ? `Mark event "${event.title}" incomplete`
              : `Mark event "${event.title}" complete`
          }
          title={event.completed ? 'Completed' : 'Mark event complete'}
          className={cn(
            'flex shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer',
            'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent',
            // Mobile: generous 44x44px touch target; Desktop: balanced compact target
            'h-11 w-11 -mr-1.5',
            compact ? 'lg:h-7 lg:w-7 lg:-mr-0.5' : 'lg:h-8 lg:w-8 lg:-mr-1',
          )}
        >
          <span
            aria-hidden="true"
            className={cn(
              'flex items-center justify-center rounded-full border-2 transition-all duration-150',
              'h-6 w-6',
              compact ? 'lg:h-4.5 lg:w-4.5' : 'lg:h-5 lg:w-5',
              event.completed
                ? 'border-transparent text-ink-inverse shadow-[var(--df-shadow-xs)]'
                : 'border-border-strong/90 bg-surface/85 hover:border-accent',
            )}
            style={event.completed ? { backgroundColor: cat.dotVar } : undefined}
          >
            {event.completed && (
              <Check className="h-3.5 w-3.5 lg:h-3 lg:w-3 stroke-[3]" />
            )}
          </span>
        </button>
      </div>
    </article>
  );
}

interface FlexibleTaskItemProps {
  task: FlexibleTask;
  categories?: readonly Category[];
  compact?: boolean;
  onSelect?: (task: FlexibleTask) => void;
  onToggleComplete?: (task: FlexibleTask) => void;
  dragHandle?: React.ReactNode;
  isOverlay?: boolean;
  isDraggingPlaceholder?: boolean;
}

/**
 * Flexible Task card rendered underneath Scheduled Events without artificial time slots.
 */
export function FlexibleTaskItem({
  task,
  categories,
  compact = false,
  onSelect,
  onToggleComplete,
  dragHandle,
  isOverlay = false,
  isDraggingPlaceholder = false,
}: FlexibleTaskItemProps) {
  const cat = resolveCategoryDisplay(task.category, categories);
  const priority = PRIORITIES[task.priority] ?? PRIORITIES.medium;
  const durationLabel = formatDuration(task.estimatedMinutes);
  const isCarriedOver = Boolean(task.originalDate && task.originalDate !== task.date);
  const isRecurring = Boolean(task.recurrenceSeriesId);
  const hasNotes = Boolean(task.description || task.notes);

  return (
    <article
      data-testid="flexible-task-card"
      data-activity-id={task.id}
      data-recurring={isRecurring ? 'true' : 'false'}
      role={isOverlay ? undefined : 'button'}
      tabIndex={isOverlay ? undefined : 0}
      onClick={() => onSelect?.(task)}
      onKeyDown={(e) => {
        if (isOverlay) return;
        if (e.key === 'Enter') {
          e.preventDefault();
          onSelect?.(task);
        }
      }}
      className={cn(
        'group flex items-start gap-2 rounded-[var(--df-radius-sm)] border bg-surface transition-all duration-150 text-left',
        compact ? 'px-2.5 py-2' : 'px-3 py-2.5',
        isOverlay
          ? 'border-accent shadow-[var(--df-shadow-md)] ring-2 ring-accent/35 cursor-grabbing scale-[1.02]'
          : isDraggingPlaceholder
            ? 'border-dashed border-accent/70 bg-accent-soft/35 opacity-40 shadow-none'
            : 'border-border-subtle shadow-[var(--df-shadow-xs)] cursor-pointer hover:border-border-strong hover:shadow-[var(--df-shadow-sm)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent',
        task.completed && !isOverlay && !isDraggingPlaceholder && 'opacity-65 bg-surface-muted',
      )}
    >
      <button
        type="button"
        onMouseDown={(e) => e.stopPropagation()}
        onTouchStart={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onKeyDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onToggleComplete?.(task);
        }}
        aria-pressed={task.completed}
        aria-label={
          task.completed
            ? `Mark "${task.title}" incomplete`
            : `Mark "${task.title}" complete`
        }
        className={cn(
          'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors cursor-pointer',
          task.completed
            ? 'bg-accent border-accent text-ink-inverse'
            : 'border-border-strong bg-surface hover:border-accent',
        )}
      >
        {task.completed && <Check className="h-3 w-3 stroke-[2.75]" />}
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-1.5">
          <p
            className={cn(
              'font-medium text-ink-primary leading-snug break-words',
              compact ? 'text-xs' : 'text-sm',
              task.completed && 'line-through text-ink-muted',
            )}
          >
            {task.title}
          </p>

          {task.priority !== 'low' && (
            <span
              className="mt-0.5 shrink-0 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold leading-none"
              style={{
                color: priority.colorVar,
                backgroundColor: priority.bgVar,
                borderColor: priority.borderVar,
              }}
              title={`${priority.label} priority`}
            >
              {priority.shortLabel}
            </span>
          )}
        </div>

        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-secondary">
            <span
              className="h-2 w-2 rounded-full shrink-0"
              style={{ backgroundColor: cat.dotVar }}
              aria-hidden="true"
            />
            {cat.label}
          </span>

          {durationLabel && (
            <span className="inline-flex items-center gap-1 rounded-full bg-subtle px-2 py-0.5 text-[11px] font-medium text-ink-secondary tabular-nums">
              <Clock className="h-2.5 w-2.5 text-ink-muted" />
              {durationLabel}
            </span>
          )}

          {isRecurring && (
            <span
              className="inline-flex items-center gap-0.5 rounded-full bg-accent-soft/80 px-1.5 py-0.5 text-[10px] font-medium text-accent-text"
              title="Recurring flexible task"
              aria-label="Recurring task"
            >
              <Repeat className="h-2.5 w-2.5" />
            </span>
          )}

          {task.reminderTime && (
            <span
              className="inline-flex items-center gap-0.5 text-[11px] text-ink-muted tabular-nums"
              title={`Reminder at ${task.reminderTime}`}
            >
              <Bell className="h-2.5 w-2.5" />
              {!compact && task.reminderTime}
            </span>
          )}

          {hasNotes && (
            <span
              className="inline-flex items-center text-ink-muted"
              title="Has notes"
              aria-label="Has notes"
            >
              <StickyNote className="h-3 w-3" />
            </span>
          )}
        </div>

        {isCarriedOver && task.originalDate && (
          <div className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-warning-soft border border-warning-border px-2 py-0.5 text-[10px] font-medium text-warning">
            <CornerDownRight className="h-2.5 w-2.5 shrink-0" />
            <span>From {format(parseISO(task.originalDate), 'MMM d')}</span>
          </div>
        )}
      </div>

      {dragHandle}
    </article>
  );
}
