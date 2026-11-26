import type {
  Activity,
  ApplyRolloverInput,
  CreateActivityInput,
  CreateFlexibleTaskInput,
  DailyNote,
  FlexibleTask,
  ISODateString,
  RecurringTaskSeries,
  UpdateActivityInput,
  UpdateRecurringSeriesInput,
} from '@/types/activity';

export interface SeriesUpdateResult {
  series: RecurringTaskSeries;
  updatedTasks: FlexibleTask[];
  removedTaskIds: string[];
}

export interface SeriesStopResult {
  removedTaskIds: string[];
}

/**
 * Storage-agnostic repository contract.
 * Implemented by LocalStorageActivityRepository (dev/offline fallback)
 * and SupabaseActivityRepository (cloud PostgreSQL + RLS + Realtime).
 */
export interface ActivityRepository {
  listAll(): Promise<Activity[]>;
  listByDateRange(startDate: ISODateString, endDate: ISODateString): Promise<Activity[]>;
  listPendingRolloverTasks(today: ISODateString): Promise<FlexibleTask[]>;
  create(input: CreateActivityInput): Promise<Activity>;
  update(id: string, patch: UpdateActivityInput): Promise<Activity>;
  remove(id: string): Promise<void>;
  applyRolloverDecision(id: string, input: ApplyRolloverInput): Promise<FlexibleTask>;
  moveFlexibleTask(
    id: string,
    targetDate: ISODateString,
    targetIndex: number,
  ): Promise<FlexibleTask[]>;
  listDailyNotes(): Promise<Record<ISODateString, DailyNote>>;
  saveDailyNote(date: ISODateString, content: string): Promise<DailyNote | null>;

  // M7.1 Optional Recurring Flexible Tasks
  listRecurringSeries(): Promise<RecurringTaskSeries[]>;
  createRecurringSeries(
    input: CreateFlexibleTaskInput,
    windowStart: ISODateString,
    windowEnd: ISODateString,
  ): Promise<{ series: RecurringTaskSeries; createdOccurrences: FlexibleTask[] }>;
  ensureRecurringOccurrences(
    windowStart: ISODateString,
    windowEnd: ISODateString,
  ): Promise<FlexibleTask[]>;
  updateRecurringSeries(
    seriesId: string,
    patch: UpdateRecurringSeriesInput,
    scope: 'future_occurrences' | 'all_incomplete',
    fromDate: ISODateString,
  ): Promise<SeriesUpdateResult>;
  skipRecurringOccurrence(taskId: string): Promise<FlexibleTask>;
  stopRecurringSeries(
    seriesId: string,
    options: { deleteFutureIncomplete?: boolean; fromDate: ISODateString },
  ): Promise<SeriesStopResult>;
  deleteRecurringSeries(
    seriesId: string,
    options: { deleteFutureIncomplete?: boolean; fromDate: ISODateString },
  ): Promise<SeriesStopResult>;

  /** Optional real-time subscription for multi-device synchronization. */
  subscribe?(onRemoteChange: () => void): () => void;
}
