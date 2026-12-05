import { useMemo, useState } from 'react';
import { format, parseISO, startOfDay } from 'date-fns';
import {
  Bell,
  BellOff,
  CheckCircle2,
  Clock,
  Globe,
  Info,
  Laptop,
  Loader2,
  Send,
  ShieldAlert,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import { cn } from '@/lib/cn';
import type { Activity } from '@/types/activity';
import {
  FLEXIBLE_REMINDER_PRESETS,
  SCHEDULED_REMINDER_PRESETS,
  SNOOZE_OPTIONS,
  type SnoozeMinutes,
} from '@/types/notification';
import { buildDailyAgendaSummary, formatTime12h } from './reminderLogic';
import type { NotificationsState } from './useNotifications';
import { startBrowserPermissionRequest } from './webPushClient';

export interface NotificationsSettingsSectionProps {
  notifications: NotificationsState;
  activities?: readonly Activity[];
}

export function NotificationsSettingsSection({
  notifications,
  activities = [],
}: NotificationsSettingsSectionProps) {
  const {
    preferences,
    subscriptions,
    pendingSnoozes,
    currentEndpoint,
    permission,
    capabilities,
    isLoading,
    isSaving,
    error,
    statusMessage,
  } = notifications;

  const [showPermissionExplainer, setShowPermissionExplainer] = useState(false);

  const todayIso = useMemo(() => format(startOfDay(new Date()), 'yyyy-MM-dd'), []);
  const agendaPreview = useMemo(
    () =>
      buildDailyAgendaSummary(
        activities,
        todayIso,
        preferences.dailyAgendaIncludeOverdue,
      ),
    [activities, todayIso, preferences.dailyAgendaIncludeOverdue],
  );

  const isCurrentDeviceRegistered = Boolean(
    currentEndpoint && subscriptions.some((s) => s.endpoint === currentEndpoint && s.isActive),
  );

  const handleToggleMaster = async () => {
    if (preferences.notificationsEnabled) {
      setShowPermissionExplainer(false);
      await notifications.updatePreferences({ notificationsEnabled: false });
      return;
    }

    // Explain why permission is needed BEFORE requesting browser permission
    if (permission === 'default') {
      setShowPermissionExplainer(true);
      return;
    }

    await notifications.enableNotificationsWithPermission();
  };

  const handleConfirmEnableWithPermission = () => {
    // Call Notification.requestPermission() synchronously inside the click handler
    // BEFORE updating React state or unmounting the clicked button.
    const pendingPermission = startBrowserPermissionRequest();
    setShowPermissionExplainer(false);
    void notifications.enableNotificationsWithPermission(pendingPermission);
  };

  const handleDirectAllowBrowserNotifications = () => {
    const pendingPermission = startBrowserPermissionRequest();
    setShowPermissionExplainer(false);
    void notifications.enableNotificationsWithPermission(pendingPermission);
  };

  const handleRegisterCurrentDeviceClick = () => {
    const pendingPermission = startBrowserPermissionRequest();
    void notifications.registerCurrentDevice(pendingPermission);
  };

  const handleTestNotificationClick = () => {
    const pendingPermission = startBrowserPermissionRequest();
    void notifications.sendTestNotification(pendingPermission);
  };

  const permissionBadge = (() => {
    switch (permission) {
      case 'granted':
        return { label: 'Allowed', tone: 'accent' as const };
      case 'denied':
        return { label: 'Blocked in browser', tone: 'neutral' as const };
      case 'unsupported':
        return { label: 'Unsupported', tone: 'neutral' as const };
      default:
        return { label: 'Not requested', tone: 'neutral' as const };
    }
  })();

  const inputBase =
    'rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface-muted px-3 py-2 text-xs sm:text-sm text-ink-primary focus:border-accent focus:bg-surface focus:outline-none transition-colors';

  return (
    <section
      aria-labelledby="notifications-settings-heading"
      data-testid="notifications-settings-section"
      className="space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2
            id="notifications-settings-heading"
            className="text-lg font-semibold tracking-tight text-ink-primary"
          >
            Notifications &amp; Reminders
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-ink-secondary">
            Per-account reminder defaults, daily agenda delivery, snoozes, and push devices.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          disabled={isSaving}
          onClick={handleTestNotificationClick}
          data-testid="send-test-notification-btn"
        >
          <Send className="h-3.5 w-3.5" />
          <span>Test Notification</span>
        </Button>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-[var(--df-radius-sm)] border border-danger-border bg-danger-soft px-3.5 py-2.5 text-xs font-medium text-danger"
        >
          {error}
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-[var(--df-radius-sm)] border border-border-today bg-accent-soft px-3.5 py-2.5 text-xs font-medium text-accent-text"
        >
          <span className="inline-flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>{statusMessage}</span>
          </span>
          <button
            type="button"
            onClick={notifications.clearFeedback}
            aria-label="Dismiss status message"
            className="cursor-pointer opacity-75 hover:opacity-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {isLoading ? (
        <Card elevated className="p-6 flex items-center gap-2 text-xs text-ink-secondary">
          <Loader2 className="h-4 w-4 animate-spin text-accent" />
          <span>Loading notification preferences...</span>
        </Card>
      ) : (
        <div className="space-y-4">
          {/* 1. GENERAL */}
          <Card elevated className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-border-subtle bg-surface px-4 py-3">
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4 text-accent" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                  General
                </h3>
              </div>
              <Badge tone={permissionBadge.tone} data-testid="permission-status-badge">
                Permission: {permissionBadge.label}
              </Badge>
            </div>

            <div className="divide-y divide-border-subtle bg-surface">
              {/* Master Toggle */}
              <div className="p-4 space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink-primary">
                      Enable DailyFlow notifications
                    </p>
                    <p className="text-xs text-ink-secondary mt-0.5">
                      Receive scheduled task reminders, flexible task reminders, snoozes, and your
                      daily agenda.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={preferences.notificationsEnabled}
                    aria-label="Enable DailyFlow notifications"
                    data-testid="master-notifications-toggle"
                    disabled={isSaving}
                    onClick={() => void handleToggleMaster()}
                    className={cn(
                      'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-60',
                      preferences.notificationsEnabled
                        ? 'bg-accent border-accent'
                        : 'bg-subtle border-border-strong',
                    )}
                  >
                    <span
                      className={cn(
                        'inline-block h-4.5 w-4.5 rounded-full bg-white shadow transition-transform',
                        preferences.notificationsEnabled ? 'translate-x-5.5' : 'translate-x-0.5',
                      )}
                    />
                  </button>
                </div>

                {/* Direct Allow Browser Notifications Banner (always reachable when permission === 'default') */}
                {permission === 'default' &&
                  capabilities.canPromptNotificationPermission &&
                  !showPermissionExplainer && (
                    <div
                      data-testid="allow-browser-notifications-banner"
                      className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--df-radius-sm)] border border-border-today bg-accent-soft/50 px-3.5 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-ink-primary">
                          Browser notification permission is not granted on this device
                        </p>
                        <p className="text-xs text-ink-secondary mt-0.5 leading-relaxed">
                          Allow notifications so DailyFlow can alert you for upcoming tasks and your
                          daily agenda.
                        </p>
                      </div>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={isSaving}
                        onClick={handleDirectAllowBrowserNotifications}
                        data-testid="allow-browser-notifications-btn"
                        className="shrink-0"
                      >
                        <Bell className="h-3.5 w-3.5" />
                        <span>Allow Browser Notifications</span>
                      </Button>
                    </div>
                  )}

                {/* Friendly Pre-Permission Explanation Prompt (never shown if denied) */}
                {showPermissionExplainer && (
                  <div
                    data-testid="permission-explainer"
                    className="rounded-[var(--df-radius-sm)] border border-border-today bg-accent-soft/60 p-3.5 space-y-2.5"
                  >
                    <p className="text-xs font-semibold text-ink-primary">
                      Why DailyFlow asks for notification permission
                    </p>
                    <p className="text-xs text-ink-secondary leading-relaxed">
                      Browser notification permission lets DailyFlow deliver your reminders and
                      daily agenda on time—even when the tab is closed on supported devices. We
                      never send promotional messages.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={isSaving}
                        onClick={handleConfirmEnableWithPermission}
                        data-testid="allow-and-enable-btn"
                      >
                        Allow &amp; Enable
                      </Button>
                      <Button
                        variant="secondary"
                        size="sm"
                        disabled={isSaving}
                        onClick={() => {
                          setShowPermissionExplainer(false);
                          void notifications.updatePreferences({
                            notificationsEnabled: true,
                          });
                        }}
                      >
                        Enable In-App Only
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setShowPermissionExplainer(false)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}

                {permission === 'denied' && (
                  <div className="flex items-start gap-2 rounded-[var(--df-radius-sm)] border border-warning-border bg-warning-soft px-3 py-2.5 text-xs text-ink-primary">
                    <ShieldAlert className="h-4 w-4 shrink-0 text-warning mt-0.5" />
                    <p className="leading-relaxed">
                      Browser notifications are currently blocked. DailyFlow will not ask again
                      automatically. To re-enable OS notifications later, allow notifications for
                      this site in your browser&apos;s address-bar site settings and reload.
                    </p>
                  </div>
                )}

                <div className="flex items-center gap-1.5 text-[11px] text-ink-muted">
                  <Globe className="h-3.5 w-3.5 shrink-0" />
                  <span>
                    Active timezone: <strong className="text-ink-secondary">{preferences.timezone}</strong>
                  </span>
                </div>
              </div>

              {/* Default Scheduled-Task Reminder */}
              <div className="p-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <label
                    htmlFor="default-scheduled-reminder"
                    className="text-sm font-medium text-ink-primary block"
                  >
                    Default scheduled-task reminder
                  </label>
                  <p className="text-xs text-ink-secondary">
                    Pre-selected when creating a new scheduled event (can be overridden per event).
                  </p>
                </div>
                <select
                  id="default-scheduled-reminder"
                  data-testid="default-scheduled-reminder-select"
                  value={
                    preferences.defaultScheduledReminderMinutes === null
                      ? ''
                      : String(preferences.defaultScheduledReminderMinutes)
                  }
                  disabled={isSaving}
                  onChange={(e) => {
                    const val = e.target.value;
                    void notifications.updatePreferences({
                      defaultScheduledReminderMinutes: val === '' ? null : Number(val),
                    });
                  }}
                  className={cn(inputBase, 'w-full sm:w-48')}
                >
                  <option value="">No reminder</option>
                  {SCHEDULED_REMINDER_PRESETS.map((opt) => (
                    <option key={opt.minutes} value={String(opt.minutes)}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Default Flexible-Task Reminder */}
              <div className="p-4 space-y-2.5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <label
                      htmlFor="default-flexible-reminder"
                      className="text-sm font-medium text-ink-primary block"
                    >
                      Default flexible-task reminder
                    </label>
                    <p className="text-xs text-ink-secondary">
                      Optional default reminder time for new flexible tasks (does not assign a
                      scheduled slot).
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      id="default-flexible-reminder"
                      data-testid="default-flexible-reminder-input"
                      type="time"
                      value={preferences.defaultFlexibleReminderTime ?? ''}
                      disabled={isSaving}
                      onChange={(e) =>
                        void notifications.updatePreferences({
                          defaultFlexibleReminderTime: e.target.value || null,
                        })
                      }
                      className={cn(inputBase, 'tabular-nums w-36')}
                    />
                    {preferences.defaultFlexibleReminderTime && (
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={isSaving}
                        onClick={() =>
                          void notifications.updatePreferences({
                            defaultFlexibleReminderTime: null,
                          })
                        }
                      >
                        Clear
                      </Button>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() =>
                      void notifications.updatePreferences({
                        defaultFlexibleReminderTime: null,
                      })
                    }
                    className={cn(
                      'rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer',
                      preferences.defaultFlexibleReminderTime === null
                        ? 'bg-accent-soft border-border-today text-accent-text'
                        : 'bg-surface-muted border-border-subtle text-ink-secondary hover:bg-subtle',
                    )}
                  >
                    None
                  </button>
                  {FLEXIBLE_REMINDER_PRESETS.map((preset) => {
                    const active = preferences.defaultFlexibleReminderTime === preset.time;
                    return (
                      <button
                        key={preset.time}
                        type="button"
                        disabled={isSaving}
                        onClick={() =>
                          void notifications.updatePreferences({
                            defaultFlexibleReminderTime: preset.time,
                          })
                        }
                        className={cn(
                          'rounded-full border px-2.5 py-1 text-[11px] font-medium tabular-nums transition-colors cursor-pointer',
                          active
                            ? 'bg-accent-soft border-border-today text-accent-text'
                            : 'bg-surface-muted border-border-subtle text-ink-secondary hover:bg-subtle',
                        )}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </Card>

          {/* 2. DAILY AGENDA */}
          <Card elevated className="overflow-hidden">
            <div className="flex items-center justify-between border-b border-border-subtle bg-surface px-4 py-3">
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-accent" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                  Daily Agenda
                </h3>
              </div>
            </div>

            <div className="divide-y divide-border-subtle bg-surface">
              <div className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-ink-primary">
                    Daily agenda notification
                  </p>
                  <p className="text-xs text-ink-secondary mt-0.5">
                    Receive one daily summary with your scheduled events, flexible tasks, and
                    optional unfinished items.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={preferences.dailyAgendaEnabled}
                  aria-label="Enable daily agenda notification"
                  data-testid="daily-agenda-toggle"
                  disabled={isSaving}
                  onClick={() =>
                    void notifications.updatePreferences({
                      dailyAgendaEnabled: !preferences.dailyAgendaEnabled,
                    })
                  }
                  className={cn(
                    'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors cursor-pointer disabled:opacity-60',
                    preferences.dailyAgendaEnabled
                      ? 'bg-accent border-accent'
                      : 'bg-subtle border-border-strong',
                  )}
                >
                  <span
                    className={cn(
                      'inline-block h-4.5 w-4.5 rounded-full bg-white shadow transition-transform',
                      preferences.dailyAgendaEnabled ? 'translate-x-5.5' : 'translate-x-0.5',
                    )}
                  />
                </button>
              </div>

              <div className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <label
                    htmlFor="daily-agenda-time"
                    className="text-sm font-medium text-ink-primary block"
                  >
                    Preferred delivery time
                  </label>
                  <p className="text-xs text-ink-secondary">
                    Delivered once per day in your local timezone ({preferences.timezone}).
                  </p>
                </div>
                <input
                  id="daily-agenda-time"
                  data-testid="daily-agenda-time-input"
                  type="time"
                  value={preferences.dailyAgendaTime}
                  disabled={isSaving}
                  onChange={(e) => {
                    if (e.target.value) {
                      void notifications.updatePreferences({
                        dailyAgendaTime: e.target.value,
                      });
                    }
                  }}
                  className={cn(inputBase, 'tabular-nums w-full sm:w-36')}
                />
              </div>

              <div className="p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-ink-primary">
                    Include overdue &amp; unfinished tasks
                  </p>
                  <p className="text-xs text-ink-secondary">
                    Show a short count of unfinished flexible tasks from previous days.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={preferences.dailyAgendaIncludeOverdue}
                  disabled={isSaving}
                  aria-label="Include overdue and unfinished tasks in daily agenda"
                  onChange={(e) =>
                    void notifications.updatePreferences({
                      dailyAgendaIncludeOverdue: e.target.checked,
                    })
                  }
                  className="h-4 w-4 rounded accent-[var(--df-accent)] cursor-pointer"
                />
              </div>

              {/* Compact Agenda Preview */}
              <div className="p-4 bg-surface-muted/70">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted mb-2">
                  Preview ({formatTime12h(preferences.dailyAgendaTime)})
                </p>
                <div
                  data-testid="daily-agenda-preview"
                  className="rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface p-3 text-xs space-y-1"
                >
                  <p className="font-semibold text-ink-primary">{agendaPreview.title}</p>
                  <pre className="whitespace-pre-wrap font-sans text-ink-secondary leading-relaxed">
                    {agendaPreview.body}
                  </pre>
                </div>
              </div>
            </div>
          </Card>

          {/* 3. REMINDERS & SNOOZE */}
          <Card elevated className="overflow-hidden">
            <div className="border-b border-border-subtle bg-surface px-4 py-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                Reminders &amp; Snooze
              </h3>
            </div>

            <div className="divide-y divide-border-subtle bg-surface">
              <div className="p-4 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-medium text-ink-primary">
                    Quick snooze duration
                  </p>
                  <p className="text-xs text-ink-secondary">
                    Default snooze button on incoming notifications (all 4 options stay available
                    in-app).
                  </p>
                </div>
                <div
                  className="inline-flex items-center gap-1 rounded-[var(--df-radius-sm)] border border-border-subtle bg-subtle p-0.5"
                  role="group"
                  aria-label="Default snooze duration"
                >
                  {SNOOZE_OPTIONS.map((mins: SnoozeMinutes) => {
                    const active = preferences.defaultSnoozeMinutes === mins;
                    return (
                      <button
                        key={mins}
                        type="button"
                        disabled={isSaving}
                        aria-pressed={active}
                        data-testid={`snooze-default-${mins}`}
                        onClick={() =>
                          void notifications.updatePreferences({
                            defaultSnoozeMinutes: mins,
                          })
                        }
                        className={cn(
                          'rounded-[6px] px-2.5 py-1.5 text-xs font-medium tabular-nums cursor-pointer transition-colors',
                          active
                            ? 'bg-surface text-accent-text font-semibold shadow-[var(--df-shadow-xs)]'
                            : 'text-ink-secondary hover:text-ink-primary',
                        )}
                      >
                        {mins === 60 ? '1h' : `${mins}m`}
                      </button>
                    );
                  })}
                </div>
              </div>

              {pendingSnoozes.length > 0 && (
                <div className="p-4 space-y-2">
                  <p className="text-xs font-semibold text-ink-secondary">
                    Active Snoozed Reminders ({pendingSnoozes.length})
                  </p>
                  <ul className="space-y-1.5">
                    {pendingSnoozes.map((sn) => (
                      <li
                        key={sn.id}
                        data-testid="pending-snooze-row"
                        className="flex items-center justify-between gap-2 rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface-muted px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-ink-primary truncate">
                            {sn.activityTitle}
                          </p>
                          <p className="text-[11px] text-ink-muted tabular-nums">
                            Fires at {format(parseISO(sn.fireAt), 'h:mm a')} ({sn.snoozeMinutes}m
                            snooze)
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void notifications.cancelSnooze(sn.id)}
                          aria-label={`Cancel snooze for ${sn.activityTitle}`}
                          className="text-danger hover:bg-danger-soft hover:text-danger shrink-0"
                        >
                          Cancel
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </Card>

          {/* 4. DEVICE MANAGEMENT */}
          <Card elevated className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle bg-surface px-4 py-3">
              <div className="flex items-center gap-2">
                <Smartphone className="h-4 w-4 text-accent" />
                <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
                  Device Management ({subscriptions.length})
                </h3>
              </div>

              <div className="flex items-center gap-2">
                {isCurrentDeviceRegistered ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={isSaving}
                    onClick={() => void notifications.unregisterCurrentDevice()}
                  >
                    <BellOff className="h-3.5 w-3.5" />
                    <span>Unregister This Device</span>
                  </Button>
                ) : (
                  <Button
                    variant="primary"
                    size="sm"
                    disabled={
                      isSaving ||
                      !capabilities.canPromptNotificationPermission ||
                      permission === 'denied'
                    }
                    onClick={handleRegisterCurrentDeviceClick}
                    data-testid="register-device-btn"
                  >
                    <Bell className="h-3.5 w-3.5" />
                    <span>Register This Device</span>
                  </Button>
                )}
              </div>
            </div>

            <div className="p-4 bg-surface space-y-3">
              {!capabilities.canUseBackgroundPush && capabilities.unsupportedReason && (
                <div
                  data-testid="push-capability-notice"
                  className="flex items-start gap-2 rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface-muted px-3 py-2.5 text-xs text-ink-secondary"
                >
                  <Info className="h-4 w-4 shrink-0 text-accent mt-0.5" />
                  <p className="leading-relaxed">{capabilities.unsupportedReason}</p>
                </div>
              )}

              {subscriptions.length === 0 ? (
                <p className="text-xs text-ink-muted py-2">
                  No push devices registered for this account yet. Register your Android PWA or
                  desktop browser to receive notifications while DailyFlow is closed.
                </p>
              ) : (
                <ul className="divide-y divide-border-subtle rounded-[var(--df-radius-sm)] border border-border-subtle overflow-hidden">
                  {subscriptions.map((sub) => {
                    const isThisDevice = currentEndpoint === sub.endpoint;
                    const isMobile = sub.platform.includes('android') || sub.platform.includes('ios');
                    return (
                      <li
                        key={sub.id}
                        data-testid="registered-device-row"
                        className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 bg-surface hover:bg-surface-muted transition-colors"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {isMobile ? (
                            <Smartphone className="h-4 w-4 shrink-0 text-ink-secondary" />
                          ) : (
                            <Laptop className="h-4 w-4 shrink-0 text-ink-secondary" />
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="text-xs sm:text-sm font-medium text-ink-primary truncate">
                                {sub.deviceLabel}
                              </p>
                              {isThisDevice && <Badge tone="accent">This device</Badge>}
                              {!sub.isActive && <Badge tone="neutral">Paused</Badge>}
                            </div>
                            <p className="text-[11px] text-ink-muted">
                              {sub.isActive ? 'Receiving background push' : 'Paused'}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <Button
                            variant="secondary"
                            size="sm"
                            disabled={isSaving}
                            onClick={() => void notifications.toggleSubscription(sub)}
                          >
                            {sub.isActive ? 'Pause' : 'Resume'}
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={isSaving}
                            onClick={() => void notifications.removeSubscription(sub.id)}
                            aria-label={`Remove device ${sub.deviceLabel}`}
                            className="text-danger hover:bg-danger-soft hover:text-danger"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </Card>
        </div>
      )}
    </section>
  );
}
