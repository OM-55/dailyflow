export type ActivityKind = 'scheduled' | 'flexible';

/**
 * Category slug (default slugs: study, work, health, personal, errands, entertainment, other;
 * plus any user-created custom category slug).
 */
export type CategoryId = string;

export type TaskPriority = 'low' | 'medium' | 'high';

export type FlexibleTaskStatus = 'active' | 'discarded' | 'skipped';

/** 0=Sunday, 1=Monday, 2=Tuesday, 3=Wednesday, 4=Thursday, 5=Friday, 6=Saturday */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6;

export type RolloverDecisionAction =
  | 'move_today'
  | 'move_tomorrow'
  | 'move_custom'
  | 'keep_original'
  | 'discard';

export type RecurrenceEditScope = 'this_occurrence' | 'future_occurrences' | 'all_incomplete';

/** ISO calendar date formatted as YYYY-MM-DD to avoid timezone shifts. */
export type ISODateString = string;

/** 24-hour clock string formatted as HH:mm (e.g., "09:00", "17:30"). */
export type TimeString = string;

export interface RolloverDecision {
  action: RolloverDecisionAction;
  decidedAt: string;
  reviewedOnDate: ISODateString;
  fromDate: ISODateString;
  toDate?: ISODateString;
}

export interface RecurrenceConfig {
  weekdays: Weekday[];
  startDate: ISODateString;
  endDate?: ISODateString;
}

/**
 * Persisted recurring template for optional recurring Flexible Tasks.
 * Individual occurrences are materialized as independent FlexibleTask records.
 */
export interface RecurringTaskSeries {
  id: string;
  title: string;
  category: CategoryId;
  priority: TaskPriority;
  estimatedMinutes?: number;
  description?: string;
  notes?: string;
  reminderTime?: TimeString;
  weekdays: Weekday[];
  startDate: ISODateString;
  endDate?: ISODateString;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

interface BaseActivity {
  id: string;
  kind: ActivityKind;
  title: string;
  date: ISODateString;
  category: CategoryId;
  description?: string;
  completed: boolean;
  /** Exact ISO timestamp when marked completed (used for stable completed-task ordering). */
  completedAt?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Fixed-time commitment. Rendered first in a day column as a single card
 * regardless of duration, and NEVER automatically rolls over.
 */
export interface ScheduledEvent extends BaseActivity {
  kind: 'scheduled';
  startTime: TimeString;
  endTime: TimeString;
  /** Optional explicit end date (YYYY-MM-DD) for overnight events; defaults to `date`. */
  endDate?: ISODateString;
  location?: string;
  reminderMinutes?: number;
  /** Optional custom clock-time reminder (HH:mm) overriding relative `reminderMinutes`. */
  reminderTime?: TimeString;
}

/**
 * Date-bound activity without a fixed start time.
 * Optional duration represents effort estimate only — never a scheduled slot.
 * May optionally belong to a RecurringTaskSeries while behaving independently.
 */
export interface FlexibleTask extends BaseActivity {
  kind: 'flexible';
  estimatedMinutes?: number;
  priority: TaskPriority;
  notes?: string;
  reminderTime?: TimeString;
  status: FlexibleTaskStatus;
  position: number;
  originalDate?: ISODateString;
  rolloverHistory: RolloverDecision[];
  lastRolloverDecision?: RolloverDecision;
  recurrenceSeriesId?: string;
  recurrenceOccurrenceDate?: ISODateString;
  recurrenceRule?: string;
  recurrenceCustomized?: boolean;
}

export type Activity = ScheduledEvent | FlexibleTask;

export interface DailyNote {
  date: ISODateString;
  content: string;
  updatedAt: string;
}

export interface CreateScheduledEventInput {
  kind: 'scheduled';
  title: string;
  date: ISODateString;
  startTime: TimeString;
  endTime: TimeString;
  endDate?: ISODateString;
  category: CategoryId;
  location?: string;
  description?: string;
  reminderMinutes?: number;
  reminderTime?: TimeString;
  completed?: boolean;
}

export interface CreateFlexibleTaskInput {
  kind: 'flexible';
  title: string;
  date: ISODateString;
  category: CategoryId;
  priority: TaskPriority;
  estimatedMinutes?: number;
  description?: string;
  notes?: string;
  reminderTime?: TimeString;
  completed?: boolean;
  position?: number;
  recurrence?: RecurrenceConfig;
}

export type CreateActivityInput = CreateScheduledEventInput | CreateFlexibleTaskInput;

export interface UpdateScheduledEventInput {
  title?: string;
  date?: ISODateString;
  startTime?: TimeString;
  endTime?: TimeString;
  endDate?: ISODateString;
  category?: CategoryId;
  location?: string;
  description?: string;
  reminderMinutes?: number;
  reminderTime?: TimeString;
  completed?: boolean;
  completedAt?: string | null;
}

export interface UpdateFlexibleTaskInput {
  title?: string;
  date?: ISODateString;
  category?: CategoryId;
  priority?: TaskPriority;
  estimatedMinutes?: number;
  description?: string;
  notes?: string;
  reminderTime?: TimeString;
  completed?: boolean;
  completedAt?: string | null;
  status?: FlexibleTaskStatus;
  position?: number;
  recurrenceCustomized?: boolean;
}

export type UpdateActivityInput = UpdateScheduledEventInput & UpdateFlexibleTaskInput;

export interface UpdateRecurringSeriesInput {
  title?: string;
  category?: CategoryId;
  priority?: TaskPriority;
  estimatedMinutes?: number;
  description?: string;
  notes?: string;
  reminderTime?: TimeString;
  weekdays?: Weekday[];
  startDate?: ISODateString;
  endDate?: ISODateString | null;
  isActive?: boolean;
}

export interface ApplyRolloverInput {
  action: RolloverDecisionAction;
  today: ISODateString;
  targetDate?: ISODateString;
}
