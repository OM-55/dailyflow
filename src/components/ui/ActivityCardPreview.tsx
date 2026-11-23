import { Check, Clock } from 'lucide-react';
import { CATEGORIES, formatDuration } from '@/lib/categories';
import { cn } from '@/lib/cn';
import type { CategoryId } from '@/types/activity';

interface ScheduledPreviewProps {
  title: string;
  startTime: string;
  endTime: string;
  category: CategoryId;
  location?: string;
  compact?: boolean;
}

/**
 * Presentational card for fixed-time Scheduled Events.
 * Always positioned at the top of a day column with a calm category rail.
 */
export function ScheduledEventCard({
  title,
  startTime,
  endTime,
  category,
  location,
  compact = false,
}: ScheduledPreviewProps) {
  const cat = CATEGORIES[category];

  return (
    <article
      className={cn(
        'group relative overflow-hidden rounded-[var(--df-radius-sm)] border shadow-[var(--df-shadow-xs)] transition-all duration-150',
        compact ? 'px-2.5 py-2' : 'px-3 py-2.5',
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
      <div className="pl-1.5 flex flex-col gap-0.5 min-w-0">
        <div className="flex items-center justify-between gap-1.5 min-w-0">
          <span
            className="tabular-nums text-[11px] font-semibold tracking-tight truncate"
            style={{ color: cat.textVar }}
          >
            {startTime} – {endTime}
          </span>
          {!compact && (
            <span
              className="text-[11px] font-medium shrink-0 opacity-85"
              style={{ color: cat.textVar }}
            >
              {cat.label}
            </span>
          )}
        </div>
        <p
          className={cn(
            'font-medium text-ink-primary leading-snug break-words',
            compact ? 'text-xs' : 'text-sm',
          )}
        >
          {title}
        </p>
        {location && !compact && (
          <p className="text-xs text-ink-secondary leading-snug truncate">{location}</p>
        )}
      </div>
    </article>
  );
}

interface FlexiblePreviewProps {
  title: string;
  category: CategoryId;
  estimatedMinutes?: number;
  completed?: boolean;
  onToggle?: () => void;
  compact?: boolean;
}

/**
 * Presentational card for Flexible Tasks.
 * Rendered below scheduled events without artificial time slots.
 */
export function FlexibleTaskCard({
  title,
  category,
  estimatedMinutes,
  completed = false,
  onToggle,
  compact = false,
}: FlexiblePreviewProps) {
  const cat = CATEGORIES[category];
  const durationLabel = formatDuration(estimatedMinutes);

  return (
    <article
      className={cn(
        'group flex items-start gap-2 rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface shadow-[var(--df-shadow-xs)] transition-all duration-150',
        'hover:border-border-strong hover:shadow-[var(--df-shadow-sm)]',
        compact ? 'px-2.5 py-2' : 'px-3 py-2.5',
        completed && 'opacity-65',
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        aria-pressed={completed}
        aria-label={completed ? `Mark "${title}" incomplete` : `Mark "${title}" complete`}
        className={cn(
          'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border transition-colors cursor-pointer',
          completed
            ? 'bg-accent border-accent text-ink-inverse'
            : 'border-border-strong bg-surface hover:border-accent',
        )}
      >
        {completed && <Check className="h-3 w-3 stroke-[2.75]" />}
      </button>

      <div className="min-w-0 flex-1">
        <p
          className={cn(
            'font-medium text-ink-primary leading-snug break-words',
            compact ? 'text-xs' : 'text-sm',
            completed && 'line-through text-ink-muted',
          )}
        >
          {title}
        </p>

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
        </div>
      </div>
    </article>
  );
}
