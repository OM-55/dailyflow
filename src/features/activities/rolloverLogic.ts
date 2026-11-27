import { addDays, format, parseISO } from 'date-fns';
import type {
  Activity,
  ApplyRolloverInput,
  FlexibleTask,
  ISODateString,
  RolloverDecision,
  ScheduledEvent,
} from '@/types/activity';

/**
 * Determines whether an activity should appear in the manual unfinished-task review.
 *
 * Rules:
 * - Scheduled events are NEVER included.
 * - Completed tasks are NEVER included.
 * - Discarded and skipped tasks are NEVER included.
 * - Only active flexible tasks strictly before `today` are considered.
 * - Once a user records `keep_original` for a task on its date (or reviewed it today),
 *   the app does not repeatedly ask about it.
 */
export function isEligibleForRollover(activity: Activity, today: ISODateString): boolean {
  if (activity.kind !== 'flexible') return false;
  if (activity.completed) return false;
  if (activity.status !== 'active') return false;
  if (activity.date >= today) return false;

  const lastDecision = activity.lastRolloverDecision;
  if (lastDecision) {
    if (lastDecision.action === 'discard') return false;
    if (lastDecision.action === 'keep_original' && lastDecision.fromDate === activity.date) {
      return false;
    }
    if (lastDecision.reviewedOnDate === today) {
      return false;
    }
  }

  return true;
}

/**
 * Pure transition for applying a user's manual rollover decision to a flexible task.
 *
 * M7.1 Fix:
 * - `move_today` ALWAYS moves an overdue unfinished flexible task to `input.today`
 *   (the actual current local YYYY-MM-DD date), NEVER `originalDate + 1` or `today + 1`.
 * - Preserves title, duration, category, priority, notes, recurrence links, originalDate & history.
 * - Never duplicates tasks.
 */
export function applyRolloverDecisionToTask(
  task: FlexibleTask,
  input: ApplyRolloverInput,
): FlexibleTask {
  const nowIso = new Date().toISOString();
  const fromDate = task.date;
  let nextDate = task.date;
  let nextStatus = task.status;
  let originalDate = task.originalDate;

  if (input.action === 'move_today') {
    nextDate = input.today;
    originalDate = task.originalDate ?? task.date;
  } else if (input.action === 'move_tomorrow') {
    // Backward-compatible fallback only; UI emits `move_today`
    nextDate = format(addDays(parseISO(input.today), 1), 'yyyy-MM-dd');
    originalDate = task.originalDate ?? task.date;
  } else if (input.action === 'move_custom') {
    if (!input.targetDate) {
      throw new Error('Custom rollover requires a targetDate');
    }
    nextDate = input.targetDate;
    originalDate = task.originalDate ?? task.date;
  } else if (input.action === 'keep_original') {
    nextDate = task.date;
    nextStatus = 'active';
  } else if (input.action === 'discard') {
    nextStatus = 'discarded';
  }

  const decision: RolloverDecision = {
    action: input.action,
    decidedAt: nowIso,
    reviewedOnDate: input.today,
    fromDate,
    ...(nextDate !== fromDate ? { toDate: nextDate } : {}),
  };

  return {
    ...task,
    date: nextDate,
    status: nextStatus,
    originalDate,
    rolloverHistory: [...task.rolloverHistory, decision],
    lastRolloverDecision: decision,
    updatedAt: nowIso,
  };
}

export interface DayActivitiesPartition {
  scheduled: ScheduledEvent[];
  flexible: FlexibleTask[];
}

export interface DayCompletionStats {
  flexibleTotal: number;
  flexibleCompleted: number;
  scheduledTotal: number;
  scheduledCompleted: number;
}

function compareCompletionSequence(
  a: { completedAt?: string; updatedAt: string },
  b: { completedAt?: string; updatedAt: string },
): number {
  const aKey = a.completedAt ?? a.updatedAt;
  const bKey = b.completedAt ?? b.updatedAt;
  return aKey.localeCompare(bKey);
}

/**
 * Partitions a day's activities cleanly:
 * - Scheduled events: unchecked first (chronological by startTime, then endTime),
 *   completed automatically moved to the bottom in stable completion sequence.
 * - Active flexible tasks: unchecked first (sorted by position),
 *   completed automatically moved to the bottom in stable completion sequence.
 * - Applied independently per calendar date without mutating task metadata.
 */
export function partitionDayActivities(
  activities: Activity[],
  date: ISODateString,
): DayActivitiesPartition {
  const scheduled: ScheduledEvent[] = [];
  const flexible: FlexibleTask[] = [];

  for (const activity of activities) {
    if (activity.date !== date) continue;
    if (activity.kind === 'scheduled') {
      scheduled.push(activity);
    } else if (activity.status === 'active') {
      flexible.push(activity);
    }
  }

  scheduled.sort((a, b) => {
    if (a.completed !== b.completed) {
      return a.completed ? 1 : -1;
    }
    if (a.completed && b.completed) {
      const seq = compareCompletionSequence(a, b);
      if (seq !== 0) return seq;
    }
    const startCmp = a.startTime.localeCompare(b.startTime);
    return startCmp !== 0 ? startCmp : a.endTime.localeCompare(b.endTime);
  });

  flexible.sort((a, b) => {
    if (a.completed !== b.completed) {
      return a.completed ? 1 : -1;
    }
    if (a.completed && b.completed) {
      const seq = compareCompletionSequence(a, b);
      if (seq !== 0) return seq;
    }
    return a.position - b.position;
  });

  return { scheduled, flexible };
}

/**
 * Computes separate statistics for flexible tasks and scheduled events.
 */
export function computeDayStats(partition: DayActivitiesPartition): DayCompletionStats {
  const flexibleTotal = partition.flexible.length;
  const flexibleCompleted = partition.flexible.filter((t) => t.completed).length;
  const scheduledTotal = partition.scheduled.length;
  const scheduledCompleted = partition.scheduled.filter((e) => e.completed).length;

  return {
    flexibleTotal,
    flexibleCompleted,
    scheduledTotal,
    scheduledCompleted,
  };
}
