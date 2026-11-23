import { reorderFlexibleTasks } from '@/features/activities/dndLogic';
import {
  applyRolloverDecisionToTask,
  isEligibleForRollover,
} from '@/features/activities/rolloverLogic';
import type {
  Activity,
  ApplyRolloverInput,
  CreateActivityInput,
  DailyNote,
  FlexibleTask,
  ISODateString,
  ScheduledEvent,
  UpdateActivityInput,
} from '@/types/activity';
import type { ActivityRepository } from './activityRepository';

const ACTIVITIES_STORAGE_KEY = 'dailyflow:v1:activities';
const DAILY_NOTES_STORAGE_KEY = 'dailyflow:v1:daily_notes';

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `df_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  window.localStorage.setItem(key, JSON.stringify(value));
}

export class LocalStorageActivityRepository implements ActivityRepository {
  private loadActivities(): Activity[] {
    const items = readJson<Activity[]>(ACTIVITIES_STORAGE_KEY, []);
    return Array.isArray(items) ? items : [];
  }

  private saveActivities(items: Activity[]): void {
    writeJson(ACTIVITIES_STORAGE_KEY, items);
  }

  async listAll(): Promise<Activity[]> {
    return this.loadActivities();
  }

  async listByDateRange(
    startDate: ISODateString,
    endDate: ISODateString,
  ): Promise<Activity[]> {
    return this.loadActivities().filter(
      (item) => item.date >= startDate && item.date <= endDate,
    );
  }

  async listPendingRolloverTasks(today: ISODateString): Promise<FlexibleTask[]> {
    return this.loadActivities()
      .filter((item): item is FlexibleTask => isEligibleForRollover(item, today))
      .sort((a, b) => {
        const dateCmp = a.date.localeCompare(b.date);
        return dateCmp !== 0 ? dateCmp : a.position - b.position;
      });
  }

  async create(input: CreateActivityInput): Promise<Activity> {
    const items = this.loadActivities();
    const nowIso = new Date().toISOString();

    let created: Activity;
    if (input.kind === 'scheduled') {
      const event: ScheduledEvent = {
        id: generateId(),
        kind: 'scheduled',
        title: input.title.trim(),
        date: input.date,
        startTime: input.startTime,
        endTime: input.endTime,
        category: input.category,
        location: input.location?.trim() || undefined,
        description: input.description?.trim() || undefined,
        reminderMinutes: input.reminderMinutes,
        completed: input.completed ?? false,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      created = event;
    } else {
      const existingForDate = items.filter(
        (a): a is FlexibleTask =>
          a.kind === 'flexible' && a.date === input.date && a.status === 'active',
      );
      const nextPosition =
        input.position ??
        (existingForDate.length > 0
          ? Math.max(...existingForDate.map((t) => t.position)) + 1
          : 0);

      const task: FlexibleTask = {
        id: generateId(),
        kind: 'flexible',
        title: input.title.trim(),
        date: input.date,
        category: input.category,
        priority: input.priority,
        estimatedMinutes:
          input.estimatedMinutes && input.estimatedMinutes > 0
            ? input.estimatedMinutes
            : undefined,
        description: input.description?.trim() || undefined,
        notes: input.notes?.trim() || undefined,
        reminderTime: input.reminderTime || undefined,
        completed: input.completed ?? false,
        status: 'active',
        position: nextPosition,
        rolloverHistory: [],
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      created = task;
    }

    this.saveActivities([...items, created]);
    return created;
  }

  async update(id: string, patch: UpdateActivityInput): Promise<Activity> {
    const items = this.loadActivities();
    const index = items.findIndex((item) => item.id === id);
    if (index === -1) {
      throw new Error(`Activity not found: ${id}`);
    }

    const existing = items[index];
    const nowIso = new Date().toISOString();
    let updated: Activity;

    if (existing.kind === 'scheduled') {
      updated = {
        ...existing,
        title: patch.title !== undefined ? patch.title.trim() : existing.title,
        date: patch.date ?? existing.date,
        startTime: patch.startTime ?? existing.startTime,
        endTime: patch.endTime ?? existing.endTime,
        category: patch.category ?? existing.category,
        location:
          patch.location !== undefined
            ? patch.location.trim() || undefined
            : existing.location,
        description:
          patch.description !== undefined
            ? patch.description.trim() || undefined
            : existing.description,
        reminderMinutes:
          'reminderMinutes' in patch ? patch.reminderMinutes : existing.reminderMinutes,
        completed: patch.completed ?? existing.completed,
        updatedAt: nowIso,
      };
    } else {
      updated = {
        ...existing,
        title: patch.title !== undefined ? patch.title.trim() : existing.title,
        date: patch.date ?? existing.date,
        category: patch.category ?? existing.category,
        priority: patch.priority ?? existing.priority,
        estimatedMinutes:
          'estimatedMinutes' in patch
            ? patch.estimatedMinutes && patch.estimatedMinutes > 0
              ? patch.estimatedMinutes
              : undefined
            : existing.estimatedMinutes,
        description:
          patch.description !== undefined
            ? patch.description.trim() || undefined
            : existing.description,
        notes:
          patch.notes !== undefined ? patch.notes.trim() || undefined : existing.notes,
        reminderTime:
          'reminderTime' in patch ? patch.reminderTime || undefined : existing.reminderTime,
        completed: patch.completed ?? existing.completed,
        status: patch.status ?? existing.status,
        position: patch.position ?? existing.position,
        updatedAt: nowIso,
      };
    }

    const nextItems = [...items];
    nextItems[index] = updated;
    this.saveActivities(nextItems);
    return updated;
  }

  async remove(id: string): Promise<void> {
    const items = this.loadActivities();
    this.saveActivities(items.filter((item) => item.id !== id));
  }

  async applyRolloverDecision(
    id: string,
    input: ApplyRolloverInput,
  ): Promise<FlexibleTask> {
    const items = this.loadActivities();
    const index = items.findIndex((item) => item.id === id);
    if (index === -1) {
      throw new Error(`Flexible task not found: ${id}`);
    }
    const existing = items[index];
    if (existing.kind !== 'flexible') {
      throw new Error('Scheduled events cannot be rolled over');
    }

    const updated = applyRolloverDecisionToTask(existing, input);

    // Assign clean end-of-day position when moved to a new date
    if (updated.date !== existing.date) {
      const targetDayTasks = items.filter(
        (a): a is FlexibleTask =>
          a.kind === 'flexible' &&
          a.id !== existing.id &&
          a.date === updated.date &&
          a.status === 'active',
      );
      updated.position =
        targetDayTasks.length > 0
          ? Math.max(...targetDayTasks.map((t) => t.position)) + 1
          : 0;
    }

    const nextItems = [...items];
    nextItems[index] = updated;
    this.saveActivities(nextItems);
    return updated;
  }

  async moveFlexibleTask(
    id: string,
    targetDate: ISODateString,
    targetIndex: number,
  ): Promise<FlexibleTask[]> {
    const items = this.loadActivities();
    const result = reorderFlexibleTasks(items, id, targetDate, targetIndex);
    if (!result) {
      throw new Error(`Active flexible task not found: ${id}`);
    }

    if (result.updatedTasks.length > 0) {
      this.saveActivities(result.allActivities);
    }

    return result.updatedTasks;
  }

  async listDailyNotes(): Promise<Record<ISODateString, DailyNote>> {
    return readJson<Record<ISODateString, DailyNote>>(DAILY_NOTES_STORAGE_KEY, {});
  }

  async saveDailyNote(date: ISODateString, content: string): Promise<DailyNote | null> {
    const notes = readJson<Record<ISODateString, DailyNote>>(DAILY_NOTES_STORAGE_KEY, {});
    const trimmed = content.trim();
    if (!trimmed) {
      delete notes[date];
      writeJson(DAILY_NOTES_STORAGE_KEY, notes);
      return null;
    }

    const saved: DailyNote = {
      date,
      content: trimmed,
      updatedAt: new Date().toISOString(),
    };
    notes[date] = saved;
    writeJson(DAILY_NOTES_STORAGE_KEY, notes);
    return saved;
  }
}
