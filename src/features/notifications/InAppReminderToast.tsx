import { Bell, CalendarDays, Clock, X } from 'lucide-react';
import { Button, Card } from '@/components/ui';
import {
  SNOOZE_OPTIONS,
  type ActiveReminderAlert,
  type SnoozeMinutes,
} from '@/types/notification';

export interface InAppReminderToastProps {
  alerts: readonly ActiveReminderAlert[];
  onSnooze: (alert: ActiveReminderAlert, minutes: SnoozeMinutes) => Promise<void>;
  onOpenAlert: (alert: ActiveReminderAlert) => void;
  onDismiss: (id: string) => void;
}

/**
 * Clean, responsive floating reminder toast with 5m / 10m / 30m / 1h snooze controls.
 */
export function InAppReminderToast({
  alerts,
  onSnooze,
  onOpenAlert,
  onDismiss,
}: InAppReminderToastProps) {
  if (alerts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-label="Active reminders"
      className="fixed bottom-4 right-3 left-3 z-50 flex flex-col gap-2.5 sm:left-auto sm:right-5 sm:w-full sm:max-w-sm pointer-events-none"
    >
      {alerts.map((alert) => {
        const canSnooze = Boolean(alert.activityId && alert.activityKind);
        return (
          <Card
            key={alert.id}
            elevated
            data-testid="in-app-reminder-toast"
            className="pointer-events-auto border-border-today bg-surface p-3.5 shadow-[var(--df-shadow-md)] space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--df-radius-sm)] bg-accent-soft text-accent-text">
                  {alert.type === 'daily_agenda' ? (
                    <CalendarDays className="h-4 w-4" />
                  ) : (
                    <Bell className="h-4 w-4" />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink-primary leading-snug break-words">
                    {alert.title}
                  </p>
                  <p className="mt-0.5 text-xs text-ink-secondary whitespace-pre-line leading-relaxed line-clamp-5">
                    {alert.body}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onDismiss(alert.id)}
                aria-label="Dismiss reminder"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] text-ink-muted hover:bg-subtle hover:text-ink-primary cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-border-subtle">
              {canSnooze ? (
                <div className="flex flex-wrap items-center gap-1">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-muted mr-0.5">
                    <Clock className="h-3 w-3" />
                    Snooze:
                  </span>
                  {SNOOZE_OPTIONS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      data-testid={`toast-snooze-${mins}`}
                      onClick={() => void onSnooze(alert, mins)}
                      className="rounded-full border border-border-subtle bg-surface-muted px-2 py-0.5 text-[11px] font-medium text-ink-primary hover:border-accent hover:text-accent-text transition-colors cursor-pointer"
                    >
                      {mins === 60 ? '1h' : `${mins}m`}
                    </button>
                  ))}
                </div>
              ) : (
                <span className="text-[11px] text-ink-muted">DailyFlow Agenda</span>
              )}

              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  onOpenAlert(alert);
                  onDismiss(alert.id);
                }}
              >
                Open
              </Button>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
