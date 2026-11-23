import type { SupabaseClient } from '@supabase/supabase-js';
import { reorderFlexibleTasks } from '@/features/activities/dndLogic';
import {
  applyRolloverDecisionToTask,
  isEligibleForRollover,
} from '@/features/activities/rolloverLogic';
import type {
  Activity,
  ApplyRolloverInput,
  CategoryId,
  CreateActivityInput,
  DailyNote,
  FlexibleTask,
  FlexibleTaskStatus,
  ISODateString,
  RolloverDecision,
  RolloverDecisionAction,
  ScheduledEvent,
  TaskPriority,
  UpdateActivityInput,
} from '@/types/activity';
import type { ActivityRepository } from './activityRepository';

interface ScheduledEventRow {
  id: string;
  user_id: string;
  title: string;
  date: string;
  start_time: string;
  end_time: string;
  category_slug: CategoryId;
  category_id: string | null;
  location: string | null;
  description: string | null;
  reminder_minutes: number | null;
  completed: boolean;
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
  status: FlexibleTaskStatus;
  position: number;
  original_date: string | null;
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
    startTime: row.start_time,
    endTime: row.end_time,
    category: row.category_slug,
    location: row.location ?? undefined,
    description: row.description ?? undefined,
    reminderMinutes: row.reminder_minutes ?? undefined,
    completed: row.completed,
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
    status: row.status,
    position: row.position,
    originalDate: row.original_date ?? undefined,
    rolloverHistory: sortedHistory,
    lastRolloverDecision:
      sortedHistory.length > 0 ? sortedHistory[sortedHistory.length - 1] : undefined,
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

function formatSupabaseError(context: string, error: { message?: string; code?: string }): Error {
  if (error.code === '42P01' || error.message?.includes('Could not find the table')) {
    return new Error(
      `Database tables are not initialized yet. Run supabase/migrations/001_initial_schema.sql in your Supabase SQL Editor.`,
    );
  }
  return new Error(`${context}: ${error.message ?? 'Unexpected cloud sync error'}`);
}

export class SupabaseActivityRepository implements ActivityRepository {
  private readonly client: SupabaseClient;
  private readonly userId: string;
  private categoryIdCache: Map<CategoryId, string> | null = null;
  private activityKindCache = new Map<string, 'scheduled' | 'flexible'>();

  constructor(client: SupabaseClient, userId: string) {
    this.client = client;
    this.userId = userId;
  }

  private async resolveCategoryId(slug: CategoryId): Promise<string | null> {
    if (!this.categoryIdCache) {
      const { data } = await this.client
        .from('categories')
        .select('id, slug')
        .eq('user_id', this.userId);

      this.categoryIdCache = new Map();
      for (const row of data ?? []) {
        this.categoryIdCache.set(row.slug as CategoryId, row.id as string);
      }
    }
    return this.categoryIdCache.get(slug) ?? null;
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
          start_time: input.startTime,
          end_time: input.endTime,
          category_slug: input.category,
          category_id: categoryId,
          location: input.location?.trim() || null,
          description: input.description?.trim() || null,
          reminder_minutes: input.reminderMinutes ?? null,
          completed: input.completed ?? false,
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
      if (patch.completed !== undefined) payload.completed = patch.completed;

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
    if (patch.completed !== undefined) payload.completed = patch.completed;
    if (patch.status !== undefined) payload.status = patch.status;
    if (patch.position !== undefined) payload.position = patch.position;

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
      .subscribe();

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      void this.client.removeChannel(channel);
    };
  }
}
