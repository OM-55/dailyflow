import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { format, isSameDay } from 'date-fns';
import { CalendarClock, CheckCircle2, Plus, StickyNote } from 'lucide-react';
import { Badge } from '@/components/ui';
import { ScheduledEventItem } from '@/features/activities/ActivityCards';
import { SortableFlexibleTask } from '@/features/activities/SortableFlexibleTask';
import type { DayCompletionStats } from '@/features/activities/rolloverLogic';
import { cn } from '@/lib/cn';
import type {
  Activity,
  DailyNote,
  FlexibleTask,
  ISODateString,
  ScheduledEvent,
} from '@/types/activity';
import type { Category } from '@/types/category';
import type { DayRange } from '@/types/calendar';
import { toISODate } from './dateUtils';

export const DAY_DROP_PREFIX = 'day-drop:';

export function getDayDropId(isoDate: ISODateString): string {
  return `${DAY_DROP_PREFIX}${isoDate}`;
}

export interface DayColumnProps {
  date: Date;
  today: Date;
  isAnchorStart: boolean;
  dayRange: DayRange;
  showMonthTag: boolean;
  scheduled: ScheduledEvent[];
  flexible: FlexibleTask[];
  categories?: readonly Category[];
  stats: DayCompletionStats;
  dailyNote?: DailyNote;
  isDragActive: boolean;
  isDropHighlighted: boolean;
  onSelectActivity: (activity: Activity) => void;
  onToggleComplete: (activity: Activity) => void;
  onAddForDate: (isoDate: ISODateString) => void;
  onOpenDailyNote: (isoDate: ISODateString) => void;
}

export function DayColumn({
  date,
  today,
  isAnchorStart,
  dayRange,
  showMonthTag,
  scheduled,
  flexible,
  categories,
  stats,
  dailyNote,
  isDragActive,
  isDropHighlighted,
  onSelectActivity,
  onToggleComplete,
  onAddForDate,
  onOpenDailyNote,
}: DayColumnProps) {
  const iso = toISODate(date);
  const isTodayDate = isSameDay(date, today);
  const isCompact = dayRange === 7;
  const hasDailyNote = Boolean(dailyNote?.content);

  const { setNodeRef: setDropRef, isOver } = useDroppable({
    id: getDayDropId(iso),
    data: {
      type: 'day-column',
      date: iso,
    },
  });

  const activeDrop = isDragActive && (isDropHighlighted || isOver);
  const flexibleIds = flexible.map((t) => t.id);

  return (
    <section
      id={`day-${iso}`}
      data-date={iso}
      aria-label={format(date, 'EEEE, MMMM d, yyyy')}
      className={cn(
        'flex flex-col min-w-0 w-full rounded-[var(--df-radius-md)] border transition-all duration-200 overflow-hidden',
        'scroll-mt-44 lg:scroll-mt-4',
        activeDrop
          ? 'border-accent bg-today-body shadow-[var(--df-shadow-md)] ring-2 ring-accent/25'
          : isTodayDate
            ? 'border-border-today bg-today-body shadow-[var(--df-shadow-sm)] ring-1 ring-accent/15'
            : isAnchorStart
              ? 'border-border-strong bg-surface-muted shadow-[var(--df-shadow-sm)]'
              : 'border-border-subtle bg-surface-muted shadow-[var(--df-shadow-xs)] hover:border-border-strong/80',
      )}
    >
      {/* Top accent strip for Today */}
      {isTodayDate && <div className="h-1 w-full bg-accent" aria-hidden="true" />}

      {/* Column Header */}
      <div
        className={cn(
          'flex items-center justify-between gap-1.5 border-b',
          isCompact ? 'px-2.5 py-2.5' : 'px-3.5 py-3',
          isTodayDate
            ? 'border-border-today/70 bg-today'
            : 'border-border-subtle bg-surface',
        )}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={cn(
              'flex shrink-0 items-center justify-center rounded-full font-semibold tabular-nums transition-colors',
              isCompact ? 'h-7 w-7 text-xs' : 'h-9 w-9 text-base',
              isTodayDate
                ? 'bg-accent text-ink-inverse shadow-[var(--df-shadow-xs)]'
                : isAnchorStart
                  ? 'bg-accent-soft text-accent-text border border-border-today/70'
                  : 'bg-subtle/80 text-ink-primary',
            )}
          >
            {format(date, 'd')}
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <p
                className={cn(
                  'font-semibold tracking-tight leading-tight truncate',
                  isCompact ? 'text-xs' : 'text-sm',
                  isTodayDate ? 'text-accent-text' : 'text-ink-primary',
                )}
              >
                {format(date, isCompact ? 'EEE' : 'EEEE')}
              </p>
              {isTodayDate && !isCompact && (
                <Badge tone="accent" className="px-1.5 py-0 text-[10px]">
                  Today
                </Badge>
              )}
            </div>
            <p className="text-[11px] font-medium text-ink-muted leading-tight mt-0.5 truncate">
              {showMonthTag ? format(date, 'MMM yyyy') : format(date, 'MMM d')}
            </p>
          </div>
        </div>

        {/* Column Quick Actions: Daily Note + Quick Add */}
        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={() => onOpenDailyNote(iso)}
            aria-label={`Daily notes for ${format(date, 'MMMM d')}`}
            title={hasDailyNote ? 'View / edit daily note' : 'Add daily note'}
            className={cn(
              'relative flex h-7 w-7 items-center justify-center rounded-[6px] transition-colors cursor-pointer',
              hasDailyNote
                ? 'text-accent-text bg-accent-soft/80 hover:bg-accent-soft'
                : 'text-ink-muted hover:bg-subtle hover:text-ink-primary',
            )}
          >
            <StickyNote className="h-3.5 w-3.5" />
            {hasDailyNote && (
              <span
                aria-hidden="true"
                className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-accent"
              />
            )}
          </button>

          <button
            type="button"
            onClick={() => onAddForDate(iso)}
            aria-label={`Add activity on ${format(date, 'MMMM d')}`}
            title={`Add activity on ${format(date, 'MMM d')}`}
            className="flex h-7 w-7 items-center justify-center rounded-[6px] text-ink-muted hover:bg-subtle hover:text-ink-primary transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Column Body: Scheduled Events (fixed, non-draggable) first, Flexible Tasks (sortable/droppable) below */}
      <div className={cn('flex flex-1 flex-col gap-3.5', isCompact ? 'p-2.5' : 'p-3.5')}>
        {/* Scheduled Events Section — intentionally NOT draggable */}
        <div className="space-y-2" data-section="scheduled">
          <div className="flex items-center justify-between gap-1 px-0.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              <CalendarClock className="h-3 w-3" />
              Scheduled
            </span>
            {stats.scheduledTotal > 0 && (
              <span
                className="tabular-nums text-[11px] font-medium text-ink-muted"
                title="Scheduled events on this day"
              >
                {stats.scheduledTotal}
              </span>
            )}
          </div>

          {scheduled.length > 0 ? (
            <div className="space-y-2">
              {scheduled.map((event) => (
                <ScheduledEventItem
                  key={event.id}
                  event={event}
                  categories={categories}
                  compact={isCompact}
                  onSelect={onSelectActivity}
                  onToggleComplete={onToggleComplete}
                />
              ))}
            </div>
          ) : (
            <div
              className={cn(
                'rounded-[var(--df-radius-sm)] border border-dashed border-border-subtle bg-surface/65 text-center',
                isCompact ? 'px-2 py-2.5' : 'px-3 py-3',
              )}
            >
              <p className="text-xs text-ink-muted">No fixed events</p>
            </div>
          )}
        </div>

        <div className="border-t border-border-subtle/80" />

        {/* Flexible Tasks Droppable & Sortable Section */}
        <div
          ref={setDropRef}
          data-section="flexible"
          data-drop-date={iso}
          data-drop-active={activeDrop ? 'true' : 'false'}
          className={cn(
            'flex flex-1 flex-col space-y-2 rounded-[var(--df-radius-sm)] transition-all duration-150',
            activeDrop && 'bg-accent-soft/35 p-1.5 -m-1.5 ring-1 ring-inset ring-accent/40',
          )}
        >
          <div className="flex items-center justify-between gap-1 px-0.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              <CheckCircle2 className="h-3 w-3" />
              Flexible
            </span>
            {stats.flexibleTotal > 0 && (
              <span
                data-testid="flexible-stats"
                className={cn(
                  'tabular-nums rounded-full px-1.5 py-0.5 text-[10px] font-semibold',
                  stats.flexibleCompleted === stats.flexibleTotal
                    ? 'bg-accent-soft text-accent-text'
                    : 'bg-subtle text-ink-secondary',
                )}
                title="Flexible task completion"
              >
                {stats.flexibleCompleted}/{stats.flexibleTotal}
              </span>
            )}
          </div>

          <SortableContext items={flexibleIds} strategy={verticalListSortingStrategy}>
            {flexible.length > 0 ? (
              <div className="space-y-2 flex-1">
                {flexible.map((task) => (
                  <SortableFlexibleTask
                    key={task.id}
                    task={task}
                    categories={categories}
                    compact={isCompact}
                    onSelect={onSelectActivity}
                    onToggleComplete={onToggleComplete}
                  />
                ))}
              </div>
            ) : (
              <div
                className={cn(
                  'flex flex-1 min-h-[76px] items-center justify-center rounded-[var(--df-radius-sm)] border border-dashed text-center transition-colors',
                  activeDrop
                    ? 'border-accent bg-accent-soft/50 text-accent-text font-medium'
                    : isDragActive
                      ? 'border-border-strong bg-surface/80 text-ink-secondary'
                      : 'border-border-subtle bg-surface/55 text-ink-muted',
                  isCompact ? 'px-2 py-3.5' : 'px-3 py-4',
                )}
              >
                <p className="text-xs leading-relaxed">
                  {activeDrop
                    ? 'Drop task here'
                    : isDragActive
                      ? 'Move here'
                      : 'No flexible tasks'}
                </p>
              </div>
            )}
          </SortableContext>
        </div>
      </div>
    </section>
  );
}
