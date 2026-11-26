import { addDays, format, parseISO } from 'date-fns';
import type { ISODateString, ScheduledEvent, TimeString } from '@/types/activity';

const MINUTES_PER_DAY = 24 * 60;
export const DEFAULT_SCHEDULED_DURATION_MINUTES = 60;

/**
 * Parses an "HH:mm" string into minutes from midnight (0..1439).
 * Returns null if the input is not a valid HH:mm time.
 */
export function timeToMinutes(time: TimeString): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(time.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/**
 * Formats minutes from midnight into "HH:mm", wrapping cleanly across 24 hours.
 */
export function minutesToTime(totalMinutes: number): TimeString {
  const normalized = ((Math.round(totalMinutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) % MINUTES_PER_DAY;
  const hours = Math.floor(normalized / 60);
  const minutes = normalized % 60;
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

/**
 * Adds a calendar day offset to an ISO date string (YYYY-MM-DD) safely in local calendar space,
 * avoiding UTC timezone shift bugs.
 */
export function addDaysISO(isoDate: ISODateString, days: number): ISODateString {
  return format(addDays(parseISO(isoDate), days), 'yyyy-MM-dd');
}

/**
 * Advances a start time by `durationMinutes`, preserving exact minutes and
 * reporting whether the resulting end time crosses midnight into the next day.
 */
export function addMinutesToTime(
  startTime: TimeString,
  durationMinutes: number,
): { endTime: TimeString; crossesMidnight: boolean } | null {
  const startMin = timeToMinutes(startTime);
  if (startMin === null) return null;

  const safeDuration = Math.max(1, Math.min(MINUTES_PER_DAY, Math.round(durationMinutes)));
  const total = startMin + safeDuration;
  return {
    endTime: minutesToTime(total),
    crossesMidnight: total >= MINUTES_PER_DAY,
  };
}

/**
 * Computes duration in minutes between startTime and endTime.
 * Handles overnight events accurately (e.g., 22:00 -> 01:00 = 180 min).
 */
export function computeEventDurationMinutes(
  startTime: TimeString,
  endTime: TimeString,
  endsNextDay: boolean,
): number {
  const startMin = timeToMinutes(startTime);
  const endMin = timeToMinutes(endTime);
  if (startMin === null || endMin === null) {
    return DEFAULT_SCHEDULED_DURATION_MINUTES;
  }

  if (endsNextDay) {
    return MINUTES_PER_DAY - startMin + endMin;
  }

  const diff = endMin - startMin;
  return diff > 0 ? diff : DEFAULT_SCHEDULED_DURATION_MINUTES;
}

/**
 * Determines whether a scheduled event spans past midnight into the next calendar day.
 */
export function isOvernightScheduledEvent(
  event: Pick<ScheduledEvent, 'date' | 'endDate' | 'startTime' | 'endTime'>,
): boolean {
  if (event.endDate && event.endDate > event.date) {
    return true;
  }
  return event.endTime <= event.startTime;
}

/**
 * Resolves the effective end ISO date of a scheduled event without mutating start date.
 */
export function getScheduledEventEndDate(
  event: Pick<ScheduledEvent, 'date' | 'endDate' | 'startTime' | 'endTime'>,
): ISODateString {
  if (event.endDate && event.endDate > event.date) {
    return event.endDate;
  }
  if (event.endTime <= event.startTime) {
    return addDaysISO(event.date, 1);
  }
  return event.date;
}

/**
 * Formats a scheduled event time range cleanly:
 * - Same-day: "09:00 – 10:00"
 * - Overnight: "22:00 (26 Nov) – 01:00 (27 Nov)"
 */
export function formatScheduledTimeRange(
  date: ISODateString,
  startTime: TimeString,
  endTime: TimeString,
  endDate?: ISODateString,
): string {
  const overnight = isOvernightScheduledEvent({ date, endDate, startTime, endTime });
  if (!overnight) {
    return `${startTime} – ${endTime}`;
  }

  const resolvedEndDate = getScheduledEventEndDate({ date, endDate, startTime, endTime });
  const startLabel = format(parseISO(date), 'd MMM');
  const endLabel = format(parseISO(resolvedEndDate), 'd MMM');
  return `${startTime} (${startLabel}) – ${endTime} (${endLabel})`;
}
