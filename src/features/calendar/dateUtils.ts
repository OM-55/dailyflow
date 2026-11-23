import {
  addDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  isSameYear,
  isWithinInterval,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import type { ISODateString } from '@/types/activity';
import type { DayRange } from '@/types/calendar';

export function toISODate(date: Date): ISODateString {
  return format(date, 'yyyy-MM-dd');
}

export function getVisibleDates(startDate: Date, dayRange: DayRange): Date[] {
  const anchor = startOfDay(startDate);
  return Array.from({ length: dayRange }, (_, index) => addDays(anchor, index));
}

export function formatHeaderMonthYear(dates: Date[]): string {
  if (dates.length === 0) return '';
  const first = dates[0];
  const last = dates[dates.length - 1];

  if (isSameMonth(first, last) && isSameYear(first, last)) {
    return format(first, 'MMMM yyyy');
  }
  if (isSameYear(first, last)) {
    return `${format(first, 'MMM')} – ${format(last, 'MMM yyyy')}`;
  }
  return `${format(first, 'MMM yyyy')} – ${format(last, 'MMM yyyy')}`;
}

export function formatDateRangeSubtitle(dates: Date[]): string {
  if (dates.length === 0) return '';
  const first = dates[0];
  const last = dates[dates.length - 1];

  if (isSameMonth(first, last) && isSameYear(first, last)) {
    return `${format(first, 'MMM d')} – ${format(last, 'd')}`;
  }
  if (isSameYear(first, last)) {
    return `${format(first, 'MMM d')} – ${format(last, 'MMM d')}`;
  }
  return `${format(first, 'MMM d, yyyy')} – ${format(last, 'MMM d, yyyy')}`;
}

export function getMonthGridDates(monthDate: Date): Date[] {
  const monthStart = startOfMonth(monthDate);
  const monthEnd = endOfMonth(monthDate);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 0 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });

  return eachDayOfInterval({ start: gridStart, end: gridEnd });
}

export function isDateInVisibleRange(date: Date, startDate: Date, endDate: Date): boolean {
  return isWithinInterval(startOfDay(date), {
    start: startOfDay(startDate),
    end: startOfDay(endDate),
  });
}
