import type {
  Activity,
  ApplyRolloverInput,
  CreateActivityInput,
  DailyNote,
  FlexibleTask,
  ISODateString,
  UpdateActivityInput,
} from '@/types/activity';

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
  /** Optional real-time subscription for multi-device synchronization. */
  subscribe?(onRemoteChange: () => void): () => void;
}
