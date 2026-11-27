import type { ISODateString, TimeString } from './activity';

export type SnoozeMinutes = 5 | 10 | 30 | 60;

export const SNOOZE_OPTIONS: readonly SnoozeMinutes[] = [5, 10, 30, 60] as const;

export const SCHEDULED_REMINDER_PRESETS: ReadonlyArray<{
  label: string;
  minutes: number;
}> = [
  { label: 'At event time', minutes: 0 },
  { label: '5 minutes before', minutes: 5 },
  { label: '10 minutes before', minutes: 10 },
  { label: '15 minutes before', minutes: 15 },
  { label: '30 minutes before', minutes: 30 },
  { label: '1 hour before', minutes: 60 },
];

export const FLEXIBLE_REMINDER_PRESETS: ReadonlyArray<{
  label: string;
  time: TimeString;
}> = [
  { label: '09:00 AM', time: '09:00' },
  { label: '12:00 PM', time: '12:00' },
  { label: '06:00 PM', time: '18:00' },
];

export interface NotificationPreferences {
  userId: string;
  notificationsEnabled: boolean;
  timezone: string;
  /** null = no default reminder; 0 = at event time; >0 = minutes before */
  defaultScheduledReminderMinutes: number | null;
  /** null = no default reminder; HH:mm = default reminder time */
  defaultFlexibleReminderTime: TimeString | null;
  defaultSnoozeMinutes: SnoozeMinutes;
  dailyAgendaEnabled: boolean;
  dailyAgendaTime: TimeString;
  dailyAgendaIncludeOverdue: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export type UpdateNotificationPreferencesInput = Partial<
  Omit<NotificationPreferences, 'userId' | 'createdAt' | 'updatedAt'>
>;

export interface PushSubscriptionRecord {
  id: string;
  userId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  deviceLabel: string;
  platform: string;
  userAgent?: string;
  isActive: boolean;
  failureCount: number;
  lastUsedAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface RegisterPushSubscriptionInput {
  endpoint: string;
  p256dh: string;
  auth: string;
  deviceLabel: string;
  platform: string;
  userAgent?: string;
}

export type SnoozeStatus = 'pending' | 'sent' | 'cancelled';

export interface NotificationSnooze {
  id: string;
  userId: string;
  activityKind: 'scheduled' | 'flexible';
  activityId: string;
  activityTitle: string;
  activityDate: ISODateString;
  snoozeMinutes: SnoozeMinutes;
  fireAt: string;
  status: SnoozeStatus;
  sentAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateSnoozeInput {
  activityKind: 'scheduled' | 'flexible';
  activityId: string;
  activityTitle: string;
  activityDate: ISODateString;
  snoozeMinutes: SnoozeMinutes;
  fireAt?: string;
}

export type NotificationType = 'scheduled' | 'flexible' | 'snooze' | 'daily_agenda';

export interface ActiveReminderAlert {
  id: string;
  idempotencyKey: string;
  type: NotificationType;
  title: string;
  body: string;
  date: ISODateString;
  activityId?: string;
  activityKind?: 'scheduled' | 'flexible';
  firedAt: string;
}

export function detectBrowserTimezone(): string {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return tz && tz.trim().length > 0 ? tz : 'UTC';
  } catch {
    return 'UTC';
  }
}

export function createDefaultNotificationPreferences(
  userId: string,
): NotificationPreferences {
  return {
    userId,
    notificationsEnabled: false,
    timezone: detectBrowserTimezone(),
    defaultScheduledReminderMinutes: 15,
    defaultFlexibleReminderTime: null,
    defaultSnoozeMinutes: 10,
    dailyAgendaEnabled: false,
    dailyAgendaTime: '08:00',
    dailyAgendaIncludeOverdue: true,
  };
}
