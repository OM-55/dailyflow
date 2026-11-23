import { format, isSameDay, isSameMonth } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui';
import { cn } from '@/lib/cn';
import {
  getMonthGridDates,
  isDateInVisibleRange,
  toISODate,
} from '@/features/calendar/dateUtils';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;

export interface MiniCalendarProps {
  month: Date;
  today: Date;
  selectedStartDate: Date;
  rangeEndDate: Date;
  onSelectDate: (date: Date) => void;
  onPreviousMonth: () => void;
  onNextMonth: () => void;
}

export function MiniCalendar({
  month,
  today,
  selectedStartDate,
  rangeEndDate,
  onSelectDate,
  onPreviousMonth,
  onNextMonth,
}: MiniCalendarProps) {
  const days = getMonthGridDates(month);

  return (
    <div className="w-full select-none" aria-label="Monthly calendar">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold tracking-tight text-ink-primary">
          {format(month, 'MMMM yyyy')}
        </h2>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            onClick={onPreviousMonth}
            aria-label="Previous month"
            className="h-7 w-7"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={onNextMonth}
            aria-label="Next month"
            className="h-7 w-7"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="mb-1.5 grid grid-cols-7 gap-1 text-center">
        {WEEKDAYS.map((day) => (
          <span
            key={day}
            className="text-[11px] font-semibold uppercase tracking-wide text-ink-muted"
          >
            {day}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1" role="grid">
        {days.map((date) => {
          const iso = toISODate(date);
          const inCurrentMonth = isSameMonth(date, month);
          const isTodayDate = isSameDay(date, today);
          const isSelectedStart = isSameDay(date, selectedStartDate);
          const inRange = isDateInVisibleRange(date, selectedStartDate, rangeEndDate);

          return (
            <button
              key={iso}
              type="button"
              onClick={() => onSelectDate(date)}
              aria-label={format(date, 'EEEE, MMMM d, yyyy')}
              aria-pressed={isSelectedStart}
              aria-current={isTodayDate ? 'date' : undefined}
              className={cn(
                'relative flex h-8 w-full items-center justify-center rounded-[var(--df-radius-sm)] text-xs tabular-nums transition-all duration-150 cursor-pointer',
                'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent',
                isSelectedStart
                  ? 'bg-accent text-ink-inverse font-semibold shadow-[var(--df-shadow-xs)]'
                  : isTodayDate
                    ? 'bg-accent-soft text-accent-text font-semibold ring-1 ring-inset ring-accent/50 hover:bg-accent-soft'
                    : inRange
                      ? 'bg-accent-soft/65 text-accent-text font-medium hover:bg-accent-soft'
                      : inCurrentMonth
                        ? 'text-ink-primary font-medium hover:bg-subtle'
                        : 'text-ink-muted/65 hover:bg-subtle hover:text-ink-secondary',
              )}
            >
              <span>{format(date, 'd')}</span>
              {isTodayDate && !isSelectedStart && (
                <span
                  aria-hidden="true"
                  className="absolute bottom-1 h-1 w-1 rounded-full bg-accent"
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
