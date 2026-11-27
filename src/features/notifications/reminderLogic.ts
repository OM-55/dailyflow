import { addDays, format, parseISO } from 'date-fns';
import { addDaysISO, minutesToTime, timeToMinutes } from '@/features/calendar/timeUtils';
import { isEligibleForRollover } from '@/features/activities/rolloverLogic';
import type {
  Activity,
  FlexibleTask,
  ISODateString,
  ScheduledEvent,
  TimeString,
} from '@/types/activity';
import type { NotificationSnooze } from '@/types/notification';

export interface ComputedReminderFire {
  date: ISODateString;
  time: TimeString;
  fireAt: Date;
}

/**
 * Formats "HH:mm" into readable 12-hour clock format (e.g. "09:00 AM", "06:30 PM").
 */
export function formatTime12h(time: TimeString): string {
  const mins = timeToMinutes(time);
  if (mins === null) return time;
  const h24 = Math.floor(mins / 60);
  const m = mins % 60;
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
}

/**
 * Constructs a local Date object from YYYY-MM-DD and HH:mm without UTC date-shift bugs.
 */
export function buildLocalDateTime(date: ISODateString, time: TimeString): Date | null {
  const mins = timeToMinutes(time);
  if (mins === null) return null;
  const base = parseISO(date);
  if (Number.isNaN(base.getTime())) return null;
  const hours = Math.floor(mins / 60);
  const minutes = mins % 60;
  return new Date(base.getFullYear(), base.getMonth(), base.getDate(), hours, minutes, 0, 0);
}

/**
 * Computes the exact reminder trigger date/time for a Scheduled Event.
 * - Completed events never trigger reminders.
 * - Supports custom clock-time reminders (`reminderTime`) as well as relative offsets
 *   (`reminderMinutes`, where 0 = at event time).
 * - Handles overnight events cleanly (always anchored to the event's start date/time)
 *   and reminders that wrap backward across midnight (e.g. 00:15 event, 30m before -> 23:45 prior day).
 */
export function computeScheduledReminderFire(
  event: ScheduledEvent,
): ComputedReminderFire | null {
  if (event.completed) return null;

  if (event.reminderTime) {
    const fireAt = buildLocalDateTime(event.date, event.reminderTime);
    if (!fireAt) return null;
    return { date: event.date, time: event.reminderTime, fireAt };
  }

  if (event.reminderMinutes === undefined || event.reminderMinutes === null) {
    return null;
  }

  const startMin = timeToMinutes(event.startTime);
  if (startMin === null) return null;

  const rawMin = startMin - event.reminderMinutes;
  const dayOffset = Math.floor(rawMin / 1440);
  const fireDate = dayOffset === 0 ? event.date : addDaysISO(event.date, dayOffset);
  const fireTime = minutesToTime(rawMin);
  const fireAt = buildLocalDateTime(fireDate, fireTime);
  if (!fireAt) return null;

  return { date: fireDate, time: fireTime, fireAt };
}

/**
 * Computes the exact reminder trigger date/time for a Flexible Task (including recurring occurrences).
 * - Never converts the flexible task into a scheduled event.
 * - Completed, discarded, or skipped tasks never trigger reminders.
 */
export function computeFlexibleReminderFire(
  task: FlexibleTask,
): ComputedReminderFire | null {
  if (task.completed || task.status !== 'active' || !task.reminderTime) {
    return null;
  }

  const fireAt = buildLocalDateTime(task.date, task.reminderTime);
  if (!fireAt) return null;

  return { date: task.date, time: task.reminderTime, fireAt };
}

export function buildScheduledIdempotencyKey(
  eventId: string,
  fireDate: ISODateString,
  fireTime: TimeString,
): string {
  return `scheduled:${eventId}:${fireDate}:${fireTime}`;
}

export function buildFlexibleIdempotencyKey(
  taskId: string,
  fireDate: ISODateString,
  fireTime: TimeString,
): string {
  return `flexible:${taskId}:${fireDate}:${fireTime}`;
}

export function buildSnoozeIdempotencyKey(snoozeId: string): string {
  return `snooze:${snoozeId}`;
}

export function buildDailyAgendaIdempotencyKey(
  date: ISODateString,
  agendaTime: TimeString,
): string {
  return `agenda:${date}:${agendaTime}`;
}

export function formatScheduledReminderSummary(
  reminderMinutes?: number | null,
  reminderTime?: TimeString | null,
): string {
  if (reminderTime) return `At ${formatTime12h(reminderTime)}`;
  if (reminderMinutes === undefined || reminderMinutes === null) return 'No reminder';
  if (reminderMinutes === 0) return 'At event time';
  if (reminderMinutes === 60) return '1 hour before';
  if (reminderMinutes % 60 === 0) return `${reminderMinutes / 60} hours before`;
  return `${reminderMinutes} minutes before`;
}

export interface DailyAgendaPayload {
  title: string;
  body: string;
  dateLabel: string;
  scheduledItems: Array<{ title: string; timeLabel: string }>;
  flexibleItems: Array<{ title: string; reminderLabel?: string }>;
  overdueItems: Array<{ title: string; dateLabel: string }>;
}

/**
 * Builds the configurable Daily Agenda notification summary for a given date.
 * - Includes active incomplete scheduled events chronologically.
 * - Includes active incomplete flexible tasks in a separate section.
 * - Optionally includes overdue unfinished flexible tasks.
 * - Excludes completed, discarded, and skipped tasks.
 * - Returns a clear empty-day message when no tasks exist.
 */
export function buildDailyAgendaSummary(
  activities: readonly Activity[],
  todayIso: ISODateString,
  includeOverdue: boolean,
): DailyAgendaPayload {
  const dateObj = parseISO(todayIso);
  const dateLabel = format(dateObj, 'EEEE, MMMM d');

  const scheduledEvents = activities
    .filter(
      (a): a is ScheduledEvent =>
        a.kind === 'scheduled' && a.date === todayIso && !a.completed,
    )
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  const flexibleTasks = activities
    .filter(
      (a): a is FlexibleTask =>
        a.kind === 'flexible' &&
        a.date === todayIso &&
        a.status === 'active' &&
        !a.completed,
    )
    .sort((a, b) => a.position - b.position);

  const overdueTasks = includeOverdue
    ? activities
        .filter((a): a is FlexibleTask => isEligibleForRollover(a, todayIso))
        .sort((a, b) => a.date.localeCompare(b.date) || a.position - b.position)
    : [];

  const scheduledItems = scheduledEvents.map((e) => ({
    title: e.title,
    timeLabel: formatTime12h(e.startTime),
  }));

  const flexibleItems = flexibleTasks.map((t) => ({
    title: t.title,
    reminderLabel: t.reminderTime ? formatTime12h(t.reminderTime) : undefined,
  }));

  const overdueItems = overdueTasks.map((t) => ({
    title: t.title,
    dateLabel: format(parseISO(t.date), 'MMM d'),
  }));

  const lines: string[] = [dateLabel];

  if (
    scheduledItems.length === 0 &&
    flexibleItems.length === 0 &&
    overdueItems.length === 0
  ) {
    lines.push('No tasks planned for today. Enjoy a light day or add your priorities.');
  } else {
    if (scheduledItems.length > 0) {
      lines.push('Scheduled:');
      for (const item of scheduledItems.slice(0, 6)) {
        lines.push(`• ${item.timeLabel} – ${item.title}`);
      }
      if (scheduledItems.length > 6) {
        lines.push(`+${scheduledItems.length - 6} more scheduled`);
      }
    }

    if (flexibleItems.length > 0) {
      lines.push('Flexible:');
      for (const item of flexibleItems.slice(0, 6)) {
        lines.push(
          item.reminderLabel
            ? `• ${item.title} (${item.reminderLabel})`
            : `• ${item.title}`,
        );
      }
      if (flexibleItems.length > 6) {
        lines.push(`+${flexibleItems.length - 6} more flexible`);
      }
    }

    if (overdueItems.length > 0) {
      lines.push(
        `Unfinished from earlier (${overdueItems.length}): ${overdueItems
          .slice(0, 3)
          .map((o) => o.title)
          .join(', ')}${overdueItems.length > 3 ? '…' : ''}`,
      );
    }
  }

  return {
    title: 'DailyFlow – Your Day',
    body: lines.join('\n'),
    dateLabel,
    scheduledItems,
    flexibleItems,
    overdueItems,
  };
}

/**
 * Checks whether a pending snooze should fire now (and its underlying activity is still active & incomplete).
 */
export function isSnoozeEligibleToFire(
  snooze: NotificationSnooze,
  activitiesById: ReadonlyMap<string, Activity>,
  nowMs: number,
): boolean {
  if (snooze.status !== 'pending') return false;
  const fireMs = new Date(snooze.fireAt).getTime();
  if (!Number.isFinite(fireMs) || fireMs > nowMs) return false;

  const activity = activitiesById.get(snooze.activityId);
  if (!activity) return false;
  if (activity.completed) return false;
  if (activity.kind === 'flexible' && activity.status !== 'active') return false;
  return true;
}

/**
 * Utility for checking a time window (e.g. fireAt within the last 10 minutes and <= now).
 */
export function isWithinFireWindow(
  fireAt: Date,
  nowMs: number,
  maxLateMs = 10 * 60 * 1000,
): boolean {
  const fireMs = fireAt.getTime();
  return fireMs <= nowMs && nowMs - fireMs <= maxLateMs;
}

// Re-export addDays safely if needed by consumers
export { addDays };
