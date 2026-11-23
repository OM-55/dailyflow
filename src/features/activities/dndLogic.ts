import type { Activity, FlexibleTask, ISODateString } from '@/types/activity';

export interface ReorderResult {
  allActivities: Activity[];
  updatedTasks: FlexibleTask[];
}

/**
 * Pure domain transition for moving or reordering a single FlexibleTask.
 * - Never touches ScheduledEvents or discarded tasks.
 * - Never duplicates tasks.
 * - Preserves all properties (title, duration, category, priority, notes, history, etc.).
 * - Re-indexes contiguous `position` values (0..n-1) on affected date(s).
 */
export function reorderFlexibleTasks(
  activities: Activity[],
  taskId: string,
  targetDate: ISODateString,
  targetIndex: number,
): ReorderResult | null {
  const moving = activities.find(
    (item): item is FlexibleTask =>
      item.id === taskId && item.kind === 'flexible' && item.status === 'active',
  );
  if (!moving) return null;

  const sourceDate = moving.date;
  const nowIso = new Date().toISOString();

  const sourceList = activities
    .filter(
      (item): item is FlexibleTask =>
        item.kind === 'flexible' &&
        item.status === 'active' &&
        item.date === sourceDate &&
        item.id !== taskId,
    )
    .sort((a, b) => a.position - b.position);

  const updatesById = new Map<string, FlexibleTask>();

  if (sourceDate === targetDate) {
    const clampedIndex = Math.max(0, Math.min(targetIndex, sourceList.length));
    const reordered = [...sourceList];
    reordered.splice(clampedIndex, 0, {
      ...moving,
      updatedAt: nowIso,
    });

    reordered.forEach((task, index) => {
      if (task.position !== index || task.id === taskId) {
        updatesById.set(task.id, {
          ...task,
          position: index,
          updatedAt: task.id === taskId ? nowIso : task.updatedAt,
        });
      }
    });
  } else {
    // Re-index remaining active tasks on source date
    sourceList.forEach((task, index) => {
      if (task.position !== index) {
        updatesById.set(task.id, {
          ...task,
          position: index,
        });
      }
    });

    // Insert moved task at targetIndex on targetDate, preserving all properties
    const targetList = activities
      .filter(
        (item): item is FlexibleTask =>
          item.kind === 'flexible' &&
          item.status === 'active' &&
          item.date === targetDate &&
          item.id !== taskId,
      )
      .sort((a, b) => a.position - b.position);

    const clampedIndex = Math.max(0, Math.min(targetIndex, targetList.length));
    const movedTask: FlexibleTask = {
      ...moving,
      date: targetDate,
      updatedAt: nowIso,
    };

    const nextTargetList = [...targetList];
    nextTargetList.splice(clampedIndex, 0, movedTask);

    nextTargetList.forEach((task, index) => {
      if (task.id === taskId || task.position !== index) {
        updatesById.set(task.id, {
          ...task,
          position: index,
        });
      }
    });
  }

  if (updatesById.size === 0) {
    return { allActivities: activities, updatedTasks: [] };
  }

  const allActivities = activities.map((item) => updatesById.get(item.id) ?? item);
  return {
    allActivities,
    updatedTasks: Array.from(updatesById.values()),
  };
}
