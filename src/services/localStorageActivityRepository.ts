import { parseISO, getDay } from 'date-fns';
import { reorderFlexibleTasks } from '@/features/activities/dndLogic';
import {
  findMissingOccurrenceDates,
  formatRecurrenceRule,
  normalizeWeekdays,
} from '@/features/activities/recurrenceLogic';
import {
  applyRolloverDecisionToTask,
  isEligibleForRollover,
} from '@/features/activities/rolloverLogic';
import type {
  Activity,
  ApplyRolloverInput,
  CreateActivityInput,
  CreateFlexibleTaskInput,
  DailyNote,
  FlexibleTask,
  ISODateString,
  RecurringTaskSeries,
  ScheduledEvent,
  UpdateActivityInput,
  UpdateRecurringSeriesInput,
} from '@/types/activity';
import type {
  ActivityRepository,
  SeriesStopResult,
  SeriesUpdateResult,
} from './activityRepository';

const ACTIVITIES_STORAGE_KEY = 'dailyflow:v1:activities';
const DAILY_NOTES_STORAGE_KEY = 'dailyflow:v1:daily_notes';
const SERIES_STORAGE_KEY = 'dailyflow:v1:recurring_series';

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

  private loadSeries(): RecurringTaskSeries[] {
    const items = readJson<RecurringTaskSeries[]>(SERIES_STORAGE_KEY, []);
    return Array.isArray(items) ? items : [];
  }

  private saveSeries(items: RecurringTaskSeries[]): void {
    writeJson(SERIES_STORAGE_KEY, items);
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
        endDate: input.endDate ?? input.date,
        startTime: input.startTime,
        endTime: input.endTime,
        category: input.category,
        location: input.location?.trim() || undefined,
        description: input.description?.trim() || undefined,
        reminderMinutes: input.reminderMinutes,
        reminderTime: input.reminderTime || undefined,
        completed: input.completed ?? false,
        completedAt: input.completed ? nowIso : undefined,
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
      const nextDate = patch.date ?? existing.date;
      updated = {
        ...existing,
        title: patch.title !== undefined ? patch.title.trim() : existing.title,
        date: nextDate,
        endDate: patch.endDate ?? existing.endDate ?? nextDate,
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
        reminderTime:
          'reminderTime' in patch ? patch.reminderTime || undefined : existing.reminderTime,
        completed: patch.completed ?? existing.completed,
        completedAt:
          patch.completed !== undefined
            ? patch.completed
              ? (patch.completedAt ?? existing.completedAt ?? nowIso)
              : undefined
            : existing.completedAt,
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
        completedAt:
          patch.completed !== undefined
            ? patch.completed
              ? (patch.completedAt ?? existing.completedAt ?? nowIso)
              : undefined
            : existing.completedAt,
        status: patch.status ?? existing.status,
        position: patch.position ?? existing.position,
        recurrenceCustomized:
          patch.recurrenceCustomized ?? existing.recurrenceCustomized,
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

  // --------------------------------------------------------------------------
  // M7.1 Optional Recurring Flexible Tasks
  // --------------------------------------------------------------------------

  async listRecurringSeries(): Promise<RecurringTaskSeries[]> {
    return this.loadSeries();
  }

  async createRecurringSeries(
    input: CreateFlexibleTaskInput,
    windowStart: ISODateString,
    windowEnd: ISODateString,
  ): Promise<{ series: RecurringTaskSeries; createdOccurrences: FlexibleTask[] }> {
    if (!input.recurrence || input.recurrence.weekdays.length === 0) {
      throw new Error('Select at least one weekday for a recurring task.');
    }

    const nowIso = new Date().toISOString();
    const series: RecurringTaskSeries = {
      id: generateId(),
      title: input.title.trim(),
      category: input.category,
      priority: input.priority,
      estimatedMinutes:
        input.estimatedMinutes && input.estimatedMinutes > 0
          ? input.estimatedMinutes
          : undefined,
      description: input.description?.trim() || undefined,
      notes: input.notes?.trim() || undefined,
      reminderTime: input.reminderTime || undefined,
      weekdays: normalizeWeekdays(input.recurrence.weekdays),
      startDate: input.recurrence.startDate || input.date,
      endDate: input.recurrence.endDate || undefined,
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    this.saveSeries([...this.loadSeries(), series]);

    const effectiveStart = series.startDate < windowStart ? series.startDate : windowStart;
    const effectiveEnd = series.startDate > windowEnd ? series.startDate : windowEnd;
    const createdOccurrences = await this.ensureRecurringOccurrences(
      effectiveStart,
      effectiveEnd,
    );

    return { series, createdOccurrences };
  }

  async ensureRecurringOccurrences(
    windowStart: ISODateString,
    windowEnd: ISODateString,
  ): Promise<FlexibleTask[]> {
    const allSeries = this.loadSeries().filter((s) => s.isActive);
    if (allSeries.length === 0) return [];

    const activities = this.loadActivities();
    const flexTasks = activities.filter((a): a is FlexibleTask => a.kind === 'flexible');
    const created: FlexibleTask[] = [];
    const nowIso = new Date().toISOString();

    for (const series of allSeries) {
      const missingDates = findMissingOccurrenceDates(
        series,
        [...flexTasks, ...created],
        windowStart,
        windowEnd,
      );
      if (missingDates.length === 0) continue;

      const rule = formatRecurrenceRule(series.weekdays);
      for (const date of missingDates) {
        const dayTasks = [...flexTasks, ...created].filter(
          (t) => t.date === date && t.status === 'active',
        );
        const nextPos =
          dayTasks.length > 0 ? Math.max(...dayTasks.map((t) => t.position)) + 1 : 0;

        created.push({
          id: generateId(),
          kind: 'flexible',
          title: series.title,
          date,
          category: series.category,
          priority: series.priority,
          estimatedMinutes: series.estimatedMinutes,
          description: series.description,
          notes: series.notes,
          reminderTime: series.reminderTime,
          completed: false,
          status: 'active',
          position: nextPos,
          rolloverHistory: [],
          recurrenceSeriesId: series.id,
          recurrenceOccurrenceDate: date,
          recurrenceRule: rule,
          recurrenceCustomized: false,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
    }

    if (created.length > 0) {
      this.saveActivities([...activities, ...created]);
    }
    return created;
  }

  async updateRecurringSeries(
    seriesId: string,
    patch: UpdateRecurringSeriesInput,
    scope: 'future_occurrences' | 'all_incomplete',
    fromDate: ISODateString,
  ): Promise<SeriesUpdateResult> {
    const seriesList = this.loadSeries();
    const idx = seriesList.findIndex((s) => s.id === seriesId);
    if (idx === -1) throw new Error('Recurring series not found.');

    const existing = seriesList[idx];
    const nowIso = new Date().toISOString();
    const nextWeekdays = patch.weekdays
      ? normalizeWeekdays(patch.weekdays)
      : existing.weekdays;
    const nextStart = patch.startDate ?? existing.startDate;
    const nextEnd =
      'endDate' in patch ? (patch.endDate ?? undefined) : existing.endDate;

    const updatedSeries: RecurringTaskSeries = {
      ...existing,
      title: patch.title !== undefined ? patch.title.trim() : existing.title,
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
      notes: patch.notes !== undefined ? patch.notes.trim() || undefined : existing.notes,
      reminderTime:
        'reminderTime' in patch ? patch.reminderTime || undefined : existing.reminderTime,
      weekdays: nextWeekdays,
      startDate: nextStart,
      endDate: nextEnd,
      isActive: patch.isActive ?? existing.isActive,
      updatedAt: nowIso,
    };

    const nextSeriesList = [...seriesList];
    nextSeriesList[idx] = updatedSeries;
    this.saveSeries(nextSeriesList);

    const rule = formatRecurrenceRule(updatedSeries.weekdays);
    const weekdaySet = new Set<number>(updatedSeries.weekdays);
    const activities = this.loadActivities();
    const updatedTasks: FlexibleTask[] = [];
    const removedTaskIds: string[] = [];

    const nextActivities: Activity[] = [];
    for (const item of activities) {
      if (
        item.kind === 'flexible' &&
        item.recurrenceSeriesId === seriesId &&
        item.status === 'active' &&
        !item.completed
      ) {
        const occDate = item.recurrenceOccurrenceDate ?? item.date;
        const inScope = scope === 'all_incomplete' || item.date >= fromDate;

        // Remove unstarted future occurrences that no longer match the updated schedule
        const matchesSchedule =
          occDate >= updatedSeries.startDate &&
          (!updatedSeries.endDate || occDate <= updatedSeries.endDate) &&
          weekdaySet.has(getDay(parseISO(occDate)));

        if (item.date >= fromDate && !matchesSchedule && !item.recurrenceCustomized) {
          removedTaskIds.push(item.id);
          continue;
        }

        if (inScope) {
          const nextTask: FlexibleTask = {
            ...item,
            title: updatedSeries.title,
            category: updatedSeries.category,
            priority: updatedSeries.priority,
            estimatedMinutes: updatedSeries.estimatedMinutes,
            description: updatedSeries.description,
            notes: updatedSeries.notes,
            reminderTime: updatedSeries.reminderTime,
            recurrenceRule: rule,
            updatedAt: nowIso,
          };
          updatedTasks.push(nextTask);
          nextActivities.push(nextTask);
          continue;
        }
      }
      nextActivities.push(item);
    }

    this.saveActivities(nextActivities);
    return { series: updatedSeries, updatedTasks, removedTaskIds };
  }

  async skipRecurringOccurrence(taskId: string): Promise<FlexibleTask> {
    const updated = await this.update(taskId, { status: 'skipped' });
    return updated as FlexibleTask;
  }

  async stopRecurringSeries(
    seriesId: string,
    options: { deleteFutureIncomplete?: boolean; fromDate: ISODateString },
  ): Promise<SeriesStopResult> {
    const seriesList = this.loadSeries();
    const nextSeries = seriesList.map((s) =>
      s.id === seriesId
        ? { ...s, isActive: false, updatedAt: new Date().toISOString() }
        : s,
    );
    this.saveSeries(nextSeries);

    const removedTaskIds: string[] = [];
    if (options.deleteFutureIncomplete) {
      const activities = this.loadActivities();
      const remaining = activities.filter((a) => {
        const shouldRemove =
          a.kind === 'flexible' &&
          a.recurrenceSeriesId === seriesId &&
          a.status === 'active' &&
          !a.completed &&
          a.date >= options.fromDate;
        if (shouldRemove) removedTaskIds.push(a.id);
        return !shouldRemove;
      });
      this.saveActivities(remaining);
    }

    return { removedTaskIds };
  }

  async deleteRecurringSeries(
    seriesId: string,
    options: { deleteFutureIncomplete?: boolean; fromDate: ISODateString },
  ): Promise<SeriesStopResult> {
    const res = await this.stopRecurringSeries(seriesId, options);
    this.saveSeries(this.loadSeries().filter((s) => s.id !== seriesId));
    // Detach remaining historical tasks cleanly
    const activities = this.loadActivities().map((a) =>
      a.kind === 'flexible' && a.recurrenceSeriesId === seriesId
        ? { ...a, recurrenceSeriesId: undefined }
        : a,
    );
    this.saveActivities(activities);
    return res;
  }
}
