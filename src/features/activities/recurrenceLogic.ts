import { eachDayOfInterval, format, getDay, parseISO } from 'date-fns';
import type {
  FlexibleTask,
  ISODateString,
  RecurringTaskSeries,
  Weekday,
} from '@/types/activity';

export interface WeekdayOption {
  value: Weekday;
  label: string;
  shortLabel: string;
  tinyLabel: string;
}

/**
 * Monday-first weekday selector matching natural weekly planning order.
 * Values follow JS / date-fns `getDay()` (0=Sun, 1=Mon, ..., 6=Sat).
 */
export const WEEKDAY_OPTIONS: readonly WeekdayOption[] = [
  { value: 1, label: 'Monday', shortLabel: 'Mon', tinyLabel: 'M' },
  { value: 2, label: 'Tuesday', shortLabel: 'Tue', tinyLabel: 'T' },
  { value: 3, label: 'Wednesday', shortLabel: 'Wed', tinyLabel: 'W' },
  { value: 4, label: 'Thursday', shortLabel: 'Thu', tinyLabel: 'T' },
  { value: 5, label: 'Friday', shortLabel: 'Fri', tinyLabel: 'F' },
  { value: 6, label: 'Saturday', shortLabel: 'Sat', tinyLabel: 'S' },
  { value: 0, label: 'Sunday', shortLabel: 'Sun', tinyLabel: 'S' },
] as const;

const DISPLAY_ORDER: Record<Weekday, number> = {
  1: 0,
  2: 1,
  3: 2,
  4: 3,
  5: 4,
  6: 5,
  0: 6,
};

export function normalizeWeekdays(weekdays: readonly Weekday[]): Weekday[] {
  const unique = Array.from(new Set(weekdays)).filter(
    (d): d is Weekday => d >= 0 && d <= 6,
  );
  return unique.sort((a, b) => DISPLAY_ORDER[a] - DISPLAY_ORDER[b]);
}

export function formatRecurrenceRule(weekdays: readonly Weekday[]): string {
  const normalized = normalizeWeekdays(weekdays);
  return `WEEKLY:${normalized.join(',')}`;
}

export function formatRecurrenceSummary(weekdays: readonly Weekday[]): string {
  const sorted = normalizeWeekdays(weekdays);
  if (sorted.length === 0) return 'One-time';
  if (sorted.length === 7) return 'Every day';

  const key = sorted.join(',');
  if (key === '1,2,3,4,5') return 'Weekdays';
  if (key === '6,0') return 'Weekends';

  const labelByVal = new Map(WEEKDAY_OPTIONS.map((w) => [w.value, w.shortLabel]));
  return sorted.map((d) => labelByVal.get(d) ?? '').join(', ');
}

/**
 * Computes all calendar dates (YYYY-MM-DD) within [windowStart..windowEnd]
 * that satisfy a recurring series' weekday mask and optional start/end bounds.
 * Uses pure date-fns local calendar math to handle month, year & leap-year transitions cleanly.
 */
export function getMatchingDatesInWindow(
  weekdays: readonly Weekday[],
  seriesStartDate: ISODateString,
  seriesEndDate: ISODateString | undefined,
  windowStart: ISODateString,
  windowEnd: ISODateString,
): ISODateString[] {
  const normalized = normalizeWeekdays(weekdays);
  if (normalized.length === 0) return [];

  const effectiveStart = seriesStartDate > windowStart ? seriesStartDate : windowStart;
  const effectiveEnd =
    seriesEndDate && seriesEndDate < windowEnd ? seriesEndDate : windowEnd;

  if (effectiveStart > effectiveEnd) return [];

  const weekdaySet = new Set<number>(normalized);
  const days = eachDayOfInterval({
    start: parseISO(effectiveStart),
    end: parseISO(effectiveEnd),
  });

  const matches: ISODateString[] = [];
  for (const day of days) {
    if (weekdaySet.has(getDay(day))) {
      matches.push(format(day, 'yyyy-MM-dd'));
    }
  }
  return matches;
}

/**
 * Returns only the occurrence dates that have NOT yet been materialized for a series.
 *
 * Duplicate-prevention guarantee:
 * Checks `recurrenceOccurrenceDate` across ALL existing flexible tasks for the series
 * (active, completed, moved to another date, skipped, or discarded), ensuring:
 * - Moved occurrences are NEVER regenerated on their original weekday.
 * - Skipped occurrences NEVER reappear.
 * - Completed occurrences are NEVER duplicated.
 */
export function findMissingOccurrenceDates(
  series: RecurringTaskSeries,
  existingTasks: readonly FlexibleTask[],
  windowStart: ISODateString,
  windowEnd: ISODateString,
): ISODateString[] {
  if (!series.isActive) return [];

  const candidateDates = getMatchingDatesInWindow(
    series.weekdays,
    series.startDate,
    series.endDate,
    windowStart,
    windowEnd,
  );
  if (candidateDates.length === 0) return [];

  const existingOccurrenceDates = new Set<ISODateString>();
  for (const task of existingTasks) {
    if (task.recurrenceSeriesId === series.id) {
      existingOccurrenceDates.add(task.recurrenceOccurrenceDate ?? task.date);
    }
  }

  return candidateDates.filter((date) => !existingOccurrenceDates.has(date));
}
