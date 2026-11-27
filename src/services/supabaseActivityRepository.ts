import type { SupabaseClient } from '@supabase/supabase-js';
import { getDay, parseISO } from 'date-fns';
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
  CategoryId,
  CreateActivityInput,
  CreateFlexibleTaskInput,
  DailyNote,
  FlexibleTask,
  FlexibleTaskStatus,
  ISODateString,
  RecurringTaskSeries,
  RolloverDecision,
  RolloverDecisionAction,
  ScheduledEvent,
  TaskPriority,
  UpdateActivityInput,
  UpdateRecurringSeriesInput,
  Weekday,
} from '@/types/activity';
import type {
  ActivityRepository,
  SeriesStopResult,
  SeriesUpdateResult,
} from './activityRepository';

interface ScheduledEventRow {
  id: string;
  user_id: string;
  title: string;
  date: string;
  end_date?: string | null;
  start_time: string;
  end_time: string;
  category_slug: CategoryId;
  category_id: string | null;
  location: string | null;
  description: string | null;
  reminder_minutes: number | null;
  reminder_time?: string | null;
  completed: boolean;
  completed_at?: string | null;
  created_at: string;
  updated_at: string;
}

interface FlexibleTaskRow {
  id: string;
  user_id: string;
  title: string;
  date: string;
  estimated_minutes: number | null;
  category_slug: CategoryId;
  category_id: string | null;
  priority: TaskPriority;
  description: string | null;
  notes: string | null;
  reminder_time: string | null;
  completed: boolean;
  completed_at?: string | null;
  status: FlexibleTaskStatus;
  position: number;
  original_date: string | null;
  recurrence_rule?: string | null;
  recurrence_series_id?: string | null;
  recurrence_occurrence_date?: string | null;
  recurrence_customized?: boolean | null;
  created_at: string;
  updated_at: string;
}

interface RecurringSeriesRow {
  id: string;
  user_id: string;
  title: string;
  estimated_minutes: number | null;
  category_slug: CategoryId;
  category_id: string | null;
  priority: TaskPriority;
  description: string | null;
  notes: string | null;
  reminder_time: string | null;
  weekdays: number[];
  start_date: string;
  end_date: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface RolloverDecisionRow {
  id: string;
  user_id: string;
  task_id: string;
  action: RolloverDecisionAction;
  reviewed_on_date: string;
  from_date: string;
  to_date: string | null;
  decided_at: string;
}

interface DailyNoteRow {
  id: string;
  user_id: string;
  date: string;
  content: string;
  updated_at: string;
}

function mapScheduledRow(row: ScheduledEventRow): ScheduledEvent {
  return {
    id: row.id,
    kind: 'scheduled',
    title: row.title,
    date: row.date,
    endDate: row.end_date ?? row.date,
    startTime: row.start_time,
    endTime: row.end_time,
    category: row.category_slug,
    location: row.location ?? undefined,
    description: row.description ?? undefined,
    reminderMinutes: row.reminder_minutes ?? undefined,
    reminderTime: row.reminder_time ?? undefined,
    completed: row.completed,
    completedAt: row.completed_at ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapRolloverRow(row: RolloverDecisionRow): RolloverDecision {
  return {
    action: row.action,
    decidedAt: row.decided_at,
    reviewedOnDate: row.reviewed_on_date,
    fromDate: row.from_date,
    toDate: row.to_date ?? undefined,
  };
}

function mapFlexibleRow(
  row: FlexibleTaskRow,
  history: RolloverDecision[],
): FlexibleTask {
  const sortedHistory = [...history].sort((a, b) =>
    a.decidedAt.localeCompare(b.decidedAt),
  );
  return {
    id: row.id,
    kind: 'flexible',
    title: row.title,
    date: row.date,
    category: row.category_slug,
    priority: row.priority,
    estimatedMinutes: row.estimated_minutes ?? undefined,
    description: row.description ?? undefined,
    notes: row.notes ?? undefined,
    reminderTime: row.reminder_time ?? undefined,
    completed: row.completed,
    completedAt: row.completed_at ?? undefined,
    status: row.status,
    position: row.position,
    originalDate: row.original_date ?? undefined,
    rolloverHistory: sortedHistory,
    lastRolloverDecision:
      sortedHistory.length > 0 ? sortedHistory[sortedHistory.length - 1] : undefined,
    recurrenceSeriesId: row.recurrence_series_id ?? undefined,
    recurrenceOccurrenceDate: row.recurrence_occurrence_date ?? undefined,
    recurrenceRule: row.recurrence_rule ?? undefined,
    recurrenceCustomized: Boolean(row.recurrence_customized),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSeriesRow(row: RecurringSeriesRow): RecurringTaskSeries {
  return {
    id: row.id,
    title: row.title,
    category: row.category_slug,
    priority: row.priority,
    estimatedMinutes: row.estimated_minutes ?? undefined,
    description: row.description ?? undefined,
    notes: row.notes ?? undefined,
    reminderTime: row.reminder_time ?? undefined,
    weekdays: normalizeWeekdays(row.weekdays as Weekday[]),
    startDate: row.start_date,
    endDate: row.end_date ?? undefined,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function groupDecisionsByTask(
  rows: RolloverDecisionRow[],
): Map<string, RolloverDecision[]> {
  const map = new Map<string, RolloverDecision[]>();
  for (const row of rows) {
    const list = map.get(row.task_id) ?? [];
    list.push(mapRolloverRow(row));
    map.set(row.task_id, list);
  }
  return map;
}

function isMissingM7TableError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    Boolean(error.message?.includes('recurring_task_series'))
  );
}

function formatSupabaseError(
  context: string,
  error: { message?: string; code?: string },
): Error {
  if (error.code === '42P01' || error.message?.includes('Could not find the table')) {
    return new Error(
      `Database tables need migration. Run supabase/migrations/003_m7_1_recurrence_categories_rollover.sql in your Supabase SQL Editor.`,
    );
  }
  return new Error(`${context}: ${error.message ?? 'Unexpected cloud sync error'}`);
}

export class SupabaseActivityRepository implements ActivityRepository {
  private readonly client: SupabaseClient;
  private readonly userId: string;
  private activityKindCache = new Map<string, 'scheduled' | 'flexible'>();

  constructor(client: SupabaseClient, userId: string) {
    this.client = client;
    this.userId = userId;
  }

  private async resolveCategoryId(slug: CategoryId): Promise<string | null> {
    const { data } = await this.client
      .from('categories')
      .select('id')
      .eq('user_id', this.userId)
      .eq('slug', slug)
      .maybeSingle();

    return (data?.id as string | undefined) ?? null;
  }

  private async fetchDecisionsForTasks(
    taskIds?: string[],
  ): Promise<Map<string, RolloverDecision[]>> {
    if (taskIds && taskIds.length === 0) return new Map();

    let query = this.client
      .from('rollover_decisions')
      .select('id, user_id, task_id, action, reviewed_on_date, from_date, to_date, decided_at')
      .eq('user_id', this.userId)
      .order('decided_at', { ascending: true });

    if (taskIds) {
      query = query.in('task_id', taskIds);
    }

    const { data, error } = await query;
    if (error) {
      throw formatSupabaseError('Failed to load rollover history', error);
    }
    return groupDecisionsByTask((data ?? []) as RolloverDecisionRow[]);
  }

  async listAll(): Promise<Activity[]> {
    const [scheduledRes, flexibleRes, decisionsRes] = await Promise.all([
      this.client
        .from('scheduled_events')
        .select('*')
        .eq('user_id', this.userId)
        .order('date', { ascending: true })
        .order('start_time', { ascending: true }),
      this.client
        .from('flexible_tasks')
        .select('*')
        .eq('user_id', this.userId)
        .order('date', { ascending: true })
        .order('position', { ascending: true }),
      this.client
        .from('rollover_decisions')
        .select('*')
        .eq('user_id', this.userId)
        .order('decided_at', { ascending: true }),
    ]);

    if (scheduledRes.error) {
      throw formatSupabaseError('Failed to load scheduled events', scheduledRes.error);
    }
    if (flexibleRes.error) {
      throw formatSupabaseError('Failed to load flexible tasks', flexibleRes.error);
    }
    if (decisionsRes.error) {
      throw formatSupabaseError('Failed to load rollover history', decisionsRes.error);
    }

    const decisionsByTask = groupDecisionsByTask(
      (decisionsRes.data ?? []) as RolloverDecisionRow[],
    );

    const scheduled = ((scheduledRes.data ?? []) as ScheduledEventRow[]).map((row) => {
      this.activityKindCache.set(row.id, 'scheduled');
      return mapScheduledRow(row);
    });

    const flexible = ((flexibleRes.data ?? []) as FlexibleTaskRow[]).map((row) => {
      this.activityKindCache.set(row.id, 'flexible');
      return mapFlexibleRow(row, decisionsByTask.get(row.id) ?? []);
    });

    return [...scheduled, ...flexible];
  }

  async listByDateRange(
    startDate: ISODateString,
    endDate: ISODateString,
  ): Promise<Activity[]> {
    const [scheduledRes, flexibleRes] = await Promise.all([
      this.client
        .from('scheduled_events')
        .select('*')
        .eq('user_id', this.userId)
        .gte('date', startDate)
        .lte('date', endDate)
        .order('date', { ascending: true })
        .order('start_time', { ascending: true }),
      this.client
        .from('flexible_tasks')
        .select('*')
        .eq('user_id', this.userId)
        .gte('date', startDate)
        .lte('date', endDate)
        .order('date', { ascending: true })
        .order('position', { ascending: true }),
    ]);

    if (scheduledRes.error) {
      throw formatSupabaseError('Failed to load scheduled events', scheduledRes.error);
    }
    if (flexibleRes.error) {
      throw formatSupabaseError('Failed to load flexible tasks', flexibleRes.error);
    }

    const flexibleRows = (flexibleRes.data ?? []) as FlexibleTaskRow[];
    const decisionsByTask = await this.fetchDecisionsForTasks(
      flexibleRows.map((r) => r.id),
    );

    const scheduled = ((scheduledRes.data ?? []) as ScheduledEventRow[]).map((row) => {
      this.activityKindCache.set(row.id, 'scheduled');
      return mapScheduledRow(row);
    });

    const flexible = flexibleRows.map((row) => {
      this.activityKindCache.set(row.id, 'flexible');
      return mapFlexibleRow(row, decisionsByTask.get(row.id) ?? []);
    });

    return [...scheduled, ...flexible];
  }

  async listPendingRolloverTasks(today: ISODateString): Promise<FlexibleTask[]> {
    const { data, error } = await this.client
      .from('flexible_tasks')
      .select('*')
      .eq('user_id', this.userId)
      .eq('status', 'active')
      .eq('completed', false)
      .lt('date', today)
      .order('date', { ascending: true })
      .order('position', { ascending: true });

    if (error) {
      throw formatSupabaseError('Failed to load pending rollover tasks', error);
    }

    const rows = (data ?? []) as FlexibleTaskRow[];
    const decisionsByTask = await this.fetchDecisionsForTasks(rows.map((r) => r.id));

    return rows
      .map((row) => mapFlexibleRow(row, decisionsByTask.get(row.id) ?? []))
      .filter((task) => isEligibleForRollover(task, today));
  }

  async create(input: CreateActivityInput): Promise<Activity> {
    const categoryId = await this.resolveCategoryId(input.category);

    if (input.kind === 'scheduled') {
      const { data, error } = await this.client
        .from('scheduled_events')
        .insert({
          user_id: this.userId,
          title: input.title.trim(),
          date: input.date,
          end_date: input.endDate ?? input.date,
          start_time: input.startTime,
          end_time: input.endTime,
          category_slug: input.category,
          category_id: categoryId,
          location: input.location?.trim() || null,
          description: input.description?.trim() || null,
          reminder_minutes: input.reminderMinutes ?? null,
          reminder_time: input.reminderTime || null,
          completed: input.completed ?? false,
          completed_at: input.completed ? new Date().toISOString() : null,
        })
        .select('*')
        .single();

      if (error || !data) {
        throw formatSupabaseError('Failed to create scheduled event', error ?? {});
      }
      const event = mapScheduledRow(data as ScheduledEventRow);
      this.activityKindCache.set(event.id, 'scheduled');
      return event;
    }

    let nextPosition = input.position;
    if (nextPosition === undefined) {
      const { data: existingPosRows, error: posError } = await this.client
        .from('flexible_tasks')
        .select('position')
        .eq('user_id', this.userId)
        .eq('date', input.date)
        .eq('status', 'active')
        .order('position', { ascending: false })
        .limit(1);

      if (posError) {
        throw formatSupabaseError('Failed to compute task position', posError);
      }

      nextPosition =
        existingPosRows && existingPosRows.length > 0
          ? (existingPosRows[0].position as number) + 1
          : 0;
    }

    const { data, error } = await this.client
      .from('flexible_tasks')
      .insert({
        user_id: this.userId,
        title: input.title.trim(),
        date: input.date,
        category_slug: input.category,
        category_id: categoryId,
        priority: input.priority,
        estimated_minutes:
          input.estimatedMinutes && input.estimatedMinutes > 0
            ? input.estimatedMinutes
            : null,
        description: input.description?.trim() || null,
        notes: input.notes?.trim() || null,
        reminder_time: input.reminderTime || null,
        completed: input.completed ?? false,
        status: 'active',
        position: nextPosition,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw formatSupabaseError('Failed to create flexible task', error ?? {});
    }

    const task = mapFlexibleRow(data as FlexibleTaskRow, []);
    this.activityKindCache.set(task.id, 'flexible');
    return task;
  }

  private async detectKind(id: string): Promise<'scheduled' | 'flexible'> {
    const cached = this.activityKindCache.get(id);
    if (cached) return cached;

    const { data: sched } = await this.client
      .from('scheduled_events')
      .select('id')
      .eq('user_id', this.userId)
      .eq('id', id)
      .maybeSingle();

    if (sched) {
      this.activityKindCache.set(id, 'scheduled');
      return 'scheduled';
    }

    const { data: flex } = await this.client
      .from('flexible_tasks')
      .select('id')
      .eq('user_id', this.userId)
      .eq('id', id)
      .maybeSingle();

    if (flex) {
      this.activityKindCache.set(id, 'flexible');
      return 'flexible';
    }

    throw new Error(`Activity not found: ${id}`);
  }

  async update(id: string, patch: UpdateActivityInput): Promise<Activity> {
    const kind = await this.detectKind(id);

    if (kind === 'scheduled') {
      const payload: Record<string, unknown> = {};
      if (patch.title !== undefined) payload.title = patch.title.trim();
      if (patch.date !== undefined) payload.date = patch.date;
      if (patch.endDate !== undefined) payload.end_date = patch.endDate;
      if (patch.startTime !== undefined) payload.start_time = patch.startTime;
      if (patch.endTime !== undefined) payload.end_time = patch.endTime;
      if (patch.category !== undefined) {
        payload.category_slug = patch.category;
        payload.category_id = await this.resolveCategoryId(patch.category);
      }
      if ('location' in patch) payload.location = patch.location?.trim() || null;
      if ('description' in patch) payload.description = patch.description?.trim() || null;
      if ('reminderMinutes' in patch) {
        payload.reminder_minutes = patch.reminderMinutes ?? null;
      }
      if ('reminderTime' in patch) {
        payload.reminder_time = patch.reminderTime || null;
      }
      if (patch.completed !== undefined) {
        payload.completed = patch.completed;
        payload.completed_at = patch.completed
          ? (patch.completedAt ?? new Date().toISOString())
          : null;
      } else if ('completedAt' in patch) {
        payload.completed_at = patch.completedAt ?? null;
      }

      const { data, error } = await this.client
        .from('scheduled_events')
        .update(payload)
        .eq('user_id', this.userId)
        .eq('id', id)
        .select('*')
        .single();

      if (error || !data) {
        throw formatSupabaseError('Failed to update scheduled event', error ?? {});
      }
      return mapScheduledRow(data as ScheduledEventRow);
    }

    const payload: Record<string, unknown> = {};
    if (patch.title !== undefined) payload.title = patch.title.trim();
    if (patch.date !== undefined) payload.date = patch.date;
    if (patch.category !== undefined) {
      payload.category_slug = patch.category;
      payload.category_id = await this.resolveCategoryId(patch.category);
    }
    if (patch.priority !== undefined) payload.priority = patch.priority;
    if ('estimatedMinutes' in patch) {
      payload.estimated_minutes =
        patch.estimatedMinutes && patch.estimatedMinutes > 0
          ? patch.estimatedMinutes
          : null;
    }
    if ('description' in patch) payload.description = patch.description?.trim() || null;
    if ('notes' in patch) payload.notes = patch.notes?.trim() || null;
    if ('reminderTime' in patch) payload.reminder_time = patch.reminderTime || null;
    if (patch.completed !== undefined) {
      payload.completed = patch.completed;
      payload.completed_at = patch.completed
        ? (patch.completedAt ?? new Date().toISOString())
        : null;
    } else if ('completedAt' in patch) {
      payload.completed_at = patch.completedAt ?? null;
    }
    if (patch.status !== undefined) payload.status = patch.status;
    if (patch.position !== undefined) payload.position = patch.position;
    if (patch.recurrenceCustomized !== undefined) {
      payload.recurrence_customized = patch.recurrenceCustomized;
    }

    const { data, error } = await this.client
      .from('flexible_tasks')
      .update(payload)
      .eq('user_id', this.userId)
      .eq('id', id)
      .select('*')
      .single();

    if (error || !data) {
      throw formatSupabaseError('Failed to update flexible task', error ?? {});
    }

    const decisions = await this.fetchDecisionsForTasks([id]);
    return mapFlexibleRow(data as FlexibleTaskRow, decisions.get(id) ?? []);
  }

  async remove(id: string): Promise<void> {
    const kind = await this.detectKind(id);
    const table = kind === 'scheduled' ? 'scheduled_events' : 'flexible_tasks';
    const { error } = await this.client
      .from(table)
      .delete()
      .eq('user_id', this.userId)
      .eq('id', id);

    if (error) {
      throw formatSupabaseError('Failed to delete activity', error);
    }
    this.activityKindCache.delete(id);
  }

  async applyRolloverDecision(
    id: string,
    input: ApplyRolloverInput,
  ): Promise<FlexibleTask> {
    const { data: taskRow, error: fetchError } = await this.client
      .from('flexible_tasks')
      .select('*')
      .eq('user_id', this.userId)
      .eq('id', id)
      .single();

    if (fetchError || !taskRow) {
      throw formatSupabaseError('Failed to find flexible task for rollover', fetchError ?? {});
    }

    const existingDecisions = await this.fetchDecisionsForTasks([id]);
    const existingTask = mapFlexibleRow(
      taskRow as FlexibleTaskRow,
      existingDecisions.get(id) ?? [],
    );

    const transitioned = applyRolloverDecisionToTask(existingTask, input);
    const decision = transitioned.lastRolloverDecision!;

    let nextPosition = transitioned.position;
    if (transitioned.date !== existingTask.date) {
      const { data: targetRows, error: posError } = await this.client
        .from('flexible_tasks')
        .select('position')
        .eq('user_id', this.userId)
        .eq('date', transitioned.date)
        .eq('status', 'active')
        .neq('id', id)
        .order('position', { ascending: false })
        .limit(1);

      if (posError) {
        throw formatSupabaseError('Failed to compute target day position', posError);
      }

      nextPosition =
        targetRows && targetRows.length > 0
          ? (targetRows[0].position as number) + 1
          : 0;
    }

    const { data: updatedRow, error: updateError } = await this.client
      .from('flexible_tasks')
      .update({
        date: transitioned.date,
        status: transitioned.status,
        position: nextPosition,
        original_date: transitioned.originalDate ?? null,
      })
      .eq('user_id', this.userId)
      .eq('id', id)
      .select('*')
      .single();

    if (updateError || !updatedRow) {
      throw formatSupabaseError('Failed to save rollover task update', updateError ?? {});
    }

    const { error: decisionError } = await this.client
      .from('rollover_decisions')
      .insert({
        user_id: this.userId,
        task_id: id,
        action: decision.action,
        reviewed_on_date: decision.reviewedOnDate,
        from_date: decision.fromDate,
        to_date: decision.toDate ?? null,
        decided_at: decision.decidedAt,
      });

    if (decisionError) {
      throw formatSupabaseError('Failed to record rollover decision history', decisionError);
    }

    return mapFlexibleRow(updatedRow as FlexibleTaskRow, transitioned.rolloverHistory);
  }

  async moveFlexibleTask(
    id: string,
    targetDate: ISODateString,
    targetIndex: number,
  ): Promise<FlexibleTask[]> {
    const { data: movingRow, error: movingError } = await this.client
      .from('flexible_tasks')
      .select('*')
      .eq('user_id', this.userId)
      .eq('id', id)
      .eq('status', 'active')
      .single();

    if (movingError || !movingRow) {
      throw formatSupabaseError('Failed to load flexible task to move', movingError ?? {});
    }

    const sourceDate = (movingRow as FlexibleTaskRow).date;
    const affectedDates =
      sourceDate === targetDate ? [sourceDate] : [sourceDate, targetDate];

    const { data: dayRows, error: dayError } = await this.client
      .from('flexible_tasks')
      .select('*')
      .eq('user_id', this.userId)
      .eq('status', 'active')
      .in('date', affectedDates)
      .order('position', { ascending: true });

    if (dayError) {
      throw formatSupabaseError('Failed to load day tasks for reordering', dayError);
    }

    const rows = (dayRows ?? []) as FlexibleTaskRow[];
    const decisionsByTask = await this.fetchDecisionsForTasks(rows.map((r) => r.id));
    const currentTasks = rows.map((row) =>
      mapFlexibleRow(row, decisionsByTask.get(row.id) ?? []),
    );

    const reordered = reorderFlexibleTasks(currentTasks, id, targetDate, targetIndex);
    if (!reordered || reordered.updatedTasks.length === 0) {
      return [];
    }

    const updateResults = await Promise.all(
      reordered.updatedTasks.map((task) =>
        this.client
          .from('flexible_tasks')
          .update({
            date: task.date,
            position: task.position,
          })
          .eq('user_id', this.userId)
          .eq('id', task.id)
          .select('*')
          .single(),
      ),
    );

    const persisted: FlexibleTask[] = [];
    for (const res of updateResults) {
      if (res.error || !res.data) {
        throw formatSupabaseError('Failed to persist task ordering', res.error ?? {});
      }
      const row = res.data as FlexibleTaskRow;
      persisted.push(mapFlexibleRow(row, decisionsByTask.get(row.id) ?? []));
    }

    return persisted;
  }

  async listDailyNotes(): Promise<Record<ISODateString, DailyNote>> {
    const { data, error } = await this.client
      .from('daily_notes')
      .select('id, user_id, date, content, updated_at')
      .eq('user_id', this.userId);

    if (error) {
      throw formatSupabaseError('Failed to load daily notes', error);
    }

    const map: Record<ISODateString, DailyNote> = {};
    for (const row of (data ?? []) as DailyNoteRow[]) {
      map[row.date] = {
        date: row.date,
        content: row.content,
        updatedAt: row.updated_at,
      };
    }
    return map;
  }

  async saveDailyNote(date: ISODateString, content: string): Promise<DailyNote | null> {
    const trimmed = content.trim();
    if (!trimmed) {
      const { error } = await this.client
        .from('daily_notes')
        .delete()
        .eq('user_id', this.userId)
        .eq('date', date);

      if (error) {
        throw formatSupabaseError('Failed to clear daily note', error);
      }
      return null;
    }

    const { data, error } = await this.client
      .from('daily_notes')
      .upsert(
        {
          user_id: this.userId,
          date,
          content: trimmed,
        },
        { onConflict: 'user_id,date' },
      )
      .select('id, user_id, date, content, updated_at')
      .single();

    if (error || !data) {
      throw formatSupabaseError('Failed to save daily note', error ?? {});
    }

    const row = data as DailyNoteRow;
    return {
      date: row.date,
      content: row.content,
      updatedAt: row.updated_at,
    };
  }

  // --------------------------------------------------------------------------
  // M7.1 Optional Recurring Flexible Tasks
  // --------------------------------------------------------------------------

  async listRecurringSeries(): Promise<RecurringTaskSeries[]> {
    const { data, error } = await this.client
      .from('recurring_task_series')
      .select('*')
      .eq('user_id', this.userId)
      .order('created_at', { ascending: true });

    if (error) {
      if (isMissingM7TableError(error)) return [];
      throw formatSupabaseError('Failed to load recurring task series', error);
    }

    return ((data ?? []) as RecurringSeriesRow[]).map(mapSeriesRow);
  }

  async createRecurringSeries(
    input: CreateFlexibleTaskInput,
    windowStart: ISODateString,
    windowEnd: ISODateString,
  ): Promise<{ series: RecurringTaskSeries; createdOccurrences: FlexibleTask[] }> {
    if (!input.recurrence || input.recurrence.weekdays.length === 0) {
      throw new Error('Select at least one weekday for a recurring task.');
    }

    const categoryId = await this.resolveCategoryId(input.category);
    const weekdays = normalizeWeekdays(input.recurrence.weekdays);
    const startDate = input.recurrence.startDate || input.date;
    const endDate = input.recurrence.endDate || null;

    const { data, error } = await this.client
      .from('recurring_task_series')
      .insert({
        user_id: this.userId,
        title: input.title.trim(),
        category_slug: input.category,
        category_id: categoryId,
        priority: input.priority,
        estimated_minutes:
          input.estimatedMinutes && input.estimatedMinutes > 0
            ? input.estimatedMinutes
            : null,
        description: input.description?.trim() || null,
        notes: input.notes?.trim() || null,
        reminder_time: input.reminderTime || null,
        weekdays,
        start_date: startDate,
        end_date: endDate,
        is_active: true,
      })
      .select('*')
      .single();

    if (error || !data) {
      throw formatSupabaseError('Failed to create recurring task series', error ?? {});
    }

    const series = mapSeriesRow(data as RecurringSeriesRow);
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
    const { data: seriesRows, error: seriesErr } = await this.client
      .from('recurring_task_series')
      .select('*')
      .eq('user_id', this.userId)
      .eq('is_active', true)
      .lte('start_date', windowEnd);

    if (seriesErr) {
      if (isMissingM7TableError(seriesErr)) return [];
      throw formatSupabaseError('Failed to check recurring series', seriesErr);
    }

    const activeSeries = ((seriesRows ?? []) as RecurringSeriesRow[])
      .map(mapSeriesRow)
      .filter((s) => !s.endDate || s.endDate >= windowStart);

    if (activeSeries.length === 0) return [];

    const seriesIds = activeSeries.map((s) => s.id);

    // Fetch ALL existing occurrence rows for these series (including skipped, completed, moved, discarded)
    // so moved/skipped occurrences are NEVER regenerated.
    const [existingSeriesTasksRes, windowDayTasksRes, categoriesRes] = await Promise.all([
      this.client
        .from('flexible_tasks')
        .select('*')
        .eq('user_id', this.userId)
        .in('recurrence_series_id', seriesIds),
      this.client
        .from('flexible_tasks')
        .select('date, position')
        .eq('user_id', this.userId)
        .eq('status', 'active')
        .gte('date', windowStart)
        .lte('date', windowEnd),
      this.client
        .from('categories')
        .select('id, slug')
        .eq('user_id', this.userId),
    ]);

    if (existingSeriesTasksRes.error) {
      throw formatSupabaseError(
        'Failed to load existing recurring occurrences',
        existingSeriesTasksRes.error,
      );
    }

    const existingTasks = ((existingSeriesTasksRes.data ?? []) as FlexibleTaskRow[]).map(
      (r) => mapFlexibleRow(r, []),
    );

    const maxPosByDate = new Map<string, number>();
    for (const row of windowDayTasksRes.data ?? []) {
      const d = row.date as string;
      const p = row.position as number;
      const cur = maxPosByDate.get(d);
      if (cur === undefined || p > cur) maxPosByDate.set(d, p);
    }

    const catIdBySlug = new Map<string, string>();
    for (const row of categoriesRes.data ?? []) {
      catIdBySlug.set(row.slug as string, row.id as string);
    }

    const insertPayloads: Record<string, unknown>[] = [];
    for (const series of activeSeries) {
      const missingDates = findMissingOccurrenceDates(
        series,
        existingTasks,
        windowStart,
        windowEnd,
      );
      if (missingDates.length === 0) continue;

      const rule = formatRecurrenceRule(series.weekdays);
      const catId = catIdBySlug.get(series.category) ?? null;

      for (const date of missingDates) {
        const nextPos = (maxPosByDate.get(date) ?? -1) + 1;
        maxPosByDate.set(date, nextPos);

        insertPayloads.push({
          user_id: this.userId,
          title: series.title,
          date,
          category_slug: series.category,
          category_id: catId,
          priority: series.priority,
          estimated_minutes: series.estimatedMinutes ?? null,
          description: series.description ?? null,
          notes: series.notes ?? null,
          reminder_time: series.reminderTime ?? null,
          completed: false,
          status: 'active',
          position: nextPos,
          recurrence_series_id: series.id,
          recurrence_occurrence_date: date,
          recurrence_rule: rule,
          recurrence_customized: false,
        });
      }
    }

    if (insertPayloads.length === 0) return [];

    // Database-level idempotency via unique (user_id, recurrence_series_id, recurrence_occurrence_date)
    const { data: insertedRows, error: upsertErr } = await this.client
      .from('flexible_tasks')
      .upsert(insertPayloads, {
        onConflict: 'user_id,recurrence_series_id,recurrence_occurrence_date',
        ignoreDuplicates: true,
      })
      .select('*');

    if (upsertErr) {
      throw formatSupabaseError('Failed to generate recurring occurrences', upsertErr);
    }

    return ((insertedRows ?? []) as FlexibleTaskRow[]).map((row) => {
      this.activityKindCache.set(row.id, 'flexible');
      return mapFlexibleRow(row, []);
    });
  }

  async updateRecurringSeries(
    seriesId: string,
    patch: UpdateRecurringSeriesInput,
    scope: 'future_occurrences' | 'all_incomplete',
    fromDate: ISODateString,
  ): Promise<SeriesUpdateResult> {
    const payload: Record<string, unknown> = {};
    if (patch.title !== undefined) payload.title = patch.title.trim();
    if (patch.category !== undefined) {
      payload.category_slug = patch.category;
      payload.category_id = await this.resolveCategoryId(patch.category);
    }
    if (patch.priority !== undefined) payload.priority = patch.priority;
    if ('estimatedMinutes' in patch) {
      payload.estimated_minutes =
        patch.estimatedMinutes && patch.estimatedMinutes > 0
          ? patch.estimatedMinutes
          : null;
    }
    if ('description' in patch) payload.description = patch.description?.trim() || null;
    if ('notes' in patch) payload.notes = patch.notes?.trim() || null;
    if ('reminderTime' in patch) payload.reminder_time = patch.reminderTime || null;
    if (patch.weekdays !== undefined) {
      payload.weekdays = normalizeWeekdays(patch.weekdays);
    }
    if (patch.startDate !== undefined) payload.start_date = patch.startDate;
    if ('endDate' in patch) payload.end_date = patch.endDate ?? null;
    if (patch.isActive !== undefined) payload.is_active = patch.isActive;

    const { data: seriesData, error: seriesErr } = await this.client
      .from('recurring_task_series')
      .update(payload)
      .eq('user_id', this.userId)
      .eq('id', seriesId)
      .select('*')
      .single();

    if (seriesErr || !seriesData) {
      throw formatSupabaseError('Failed to update recurring series', seriesErr ?? {});
    }

    const updatedSeries = mapSeriesRow(seriesData as RecurringSeriesRow);
    const rule = formatRecurrenceRule(updatedSeries.weekdays);
    const weekdaySet = new Set<number>(updatedSeries.weekdays);
    const categoryId = await this.resolveCategoryId(updatedSeries.category);

    // Fetch active incomplete occurrences in this series
    let query = this.client
      .from('flexible_tasks')
      .select('*')
      .eq('user_id', this.userId)
      .eq('recurrence_series_id', seriesId)
      .eq('status', 'active')
      .eq('completed', false);

    if (scope === 'future_occurrences') {
      query = query.gte('date', fromDate);
    }

    const { data: occRows, error: occErr } = await query;
    if (occErr) {
      throw formatSupabaseError('Failed to load recurring occurrences to update', occErr);
    }

    const toRemoveIds: string[] = [];
    const toUpdateIds: string[] = [];

    for (const row of (occRows ?? []) as FlexibleTaskRow[]) {
      const occDate = row.recurrence_occurrence_date ?? row.date;
      const matchesSchedule =
        occDate >= updatedSeries.startDate &&
        (!updatedSeries.endDate || occDate <= updatedSeries.endDate) &&
        weekdaySet.has(getDay(parseISO(occDate)));

      if (row.date >= fromDate && !matchesSchedule && !row.recurrence_customized) {
        toRemoveIds.push(row.id);
      } else {
        toUpdateIds.push(row.id);
      }
    }

    if (toRemoveIds.length > 0) {
      const { error: delErr } = await this.client
        .from('flexible_tasks')
        .delete()
        .eq('user_id', this.userId)
        .in('id', toRemoveIds);
      if (delErr) {
        throw formatSupabaseError('Failed to clean up unmatching future occurrences', delErr);
      }
    }

    let updatedTasks: FlexibleTask[] = [];
    if (toUpdateIds.length > 0) {
      const { data: updatedRows, error: updErr } = await this.client
        .from('flexible_tasks')
        .update({
          title: updatedSeries.title,
          category_slug: updatedSeries.category,
          category_id: categoryId,
          priority: updatedSeries.priority,
          estimated_minutes: updatedSeries.estimatedMinutes ?? null,
          description: updatedSeries.description ?? null,
          notes: updatedSeries.notes ?? null,
          reminder_time: updatedSeries.reminderTime ?? null,
          recurrence_rule: rule,
        })
        .eq('user_id', this.userId)
        .in('id', toUpdateIds)
        .select('*');

      if (updErr) {
        throw formatSupabaseError('Failed to update series occurrences', updErr);
      }

      const decisions = await this.fetchDecisionsForTasks(toUpdateIds);
      updatedTasks = ((updatedRows ?? []) as FlexibleTaskRow[]).map((r) =>
        mapFlexibleRow(r, decisions.get(r.id) ?? []),
      );
    }

    return {
      series: updatedSeries,
      updatedTasks,
      removedTaskIds: toRemoveIds,
    };
  }

  async skipRecurringOccurrence(taskId: string): Promise<FlexibleTask> {
    const updated = await this.update(taskId, { status: 'skipped' });
    return updated as FlexibleTask;
  }

  async stopRecurringSeries(
    seriesId: string,
    options: { deleteFutureIncomplete?: boolean; fromDate: ISODateString },
  ): Promise<SeriesStopResult> {
    const { error: stopErr } = await this.client
      .from('recurring_task_series')
      .update({ is_active: false })
      .eq('user_id', this.userId)
      .eq('id', seriesId);

    if (stopErr) {
      throw formatSupabaseError('Failed to stop recurring series', stopErr);
    }

    const removedTaskIds: string[] = [];
    if (options.deleteFutureIncomplete) {
      const { data: deleted, error: delErr } = await this.client
        .from('flexible_tasks')
        .delete()
        .eq('user_id', this.userId)
        .eq('recurrence_series_id', seriesId)
        .eq('status', 'active')
        .eq('completed', false)
        .gte('date', options.fromDate)
        .select('id');

      if (delErr) {
        throw formatSupabaseError('Failed to remove future occurrences', delErr);
      }
      for (const row of deleted ?? []) {
        removedTaskIds.push(row.id as string);
      }
    }

    return { removedTaskIds };
  }

  async deleteRecurringSeries(
    seriesId: string,
    options: { deleteFutureIncomplete?: boolean; fromDate: ISODateString },
  ): Promise<SeriesStopResult> {
    const res = await this.stopRecurringSeries(seriesId, options);

    const { error: delSeriesErr } = await this.client
      .from('recurring_task_series')
      .delete()
      .eq('user_id', this.userId)
      .eq('id', seriesId);

    if (delSeriesErr) {
      throw formatSupabaseError('Failed to delete recurring series', delSeriesErr);
    }

    return res;
  }

  subscribe(onRemoteChange: () => void): () => void {
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;

    const triggerSync = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        onRemoteChange();
      }, 150);
    };

    const filter = `user_id=eq.${this.userId}`;
    const channel = this.client
      .channel(`dailyflow-sync:${this.userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'scheduled_events', filter },
        triggerSync,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'flexible_tasks', filter },
        triggerSync,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'rollover_decisions', filter },
        triggerSync,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'daily_notes', filter },
        triggerSync,
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'recurring_task_series', filter },
        triggerSync,
      )
      .subscribe();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      void this.client.removeChannel(channel);
    };
  }
}
