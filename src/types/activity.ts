export type ActivityKind = 'scheduled' | 'flexible';

export type CategoryId = 'study' | 'work' | 'health' | 'personal' | 'errands' | 'other';

export type TaskPriority = 'low' | 'medium' | 'high';

export type FlexibleTaskStatus = 'active' | 'discarded';

export type RolloverDecisionAction =
  | 'move_tomorrow'
  | 'move_custom'
  | 'keep_original'
  | 'discard';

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

interface BaseActivity {
  id: string;
  kind: ActivityKind;
  title: string;
  date: ISODateString;
  category: CategoryId;
  description?: string;
  completed: boolean;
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
  location?: string;
  reminderMinutes?: number;
}

/**
 * Date-bound activity without a fixed start time.
 * Optional duration represents effort estimate only — never a scheduled slot.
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
  category: CategoryId;
  location?: string;
  description?: string;
  reminderMinutes?: number;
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
}

export type CreateActivityInput = CreateScheduledEventInput | CreateFlexibleTaskInput;

export interface UpdateScheduledEventInput {
  title?: string;
  date?: ISODateString;
  startTime?: TimeString;
  endTime?: TimeString;
  category?: CategoryId;
  location?: string;
  description?: string;
  reminderMinutes?: number;
  completed?: boolean;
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
  status?: FlexibleTaskStatus;
  position?: number;
}

export type UpdateActivityInput = UpdateScheduledEventInput & UpdateFlexibleTaskInput;

export interface ApplyRolloverInput {
  action: RolloverDecisionAction;
  today: ISODateString;
  targetDate?: ISODateString;
}
