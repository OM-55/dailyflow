import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { format, startOfDay } from 'date-fns';
import { supabase } from '@/lib/supabaseClient';
import {
  LocalStorageNotificationRepository,
  type NotificationRepository,
} from '@/services/notificationRepository';
import type { Activity, ISODateString } from '@/types/activity';
import {
  createDefaultNotificationPreferences,
  detectBrowserTimezone,
  type ActiveReminderAlert,
  type NotificationPreferences,
  type NotificationSnooze,
  type PushSubscriptionRecord,
  type SnoozeMinutes,
  type UpdateNotificationPreferencesInput,
} from '@/types/notification';
import {
  buildDailyAgendaIdempotencyKey,
  buildDailyAgendaSummary,
  buildFlexibleIdempotencyKey,
  buildLocalDateTime,
  buildScheduledIdempotencyKey,
  buildSnoozeIdempotencyKey,
  computeFlexibleReminderFire,
  computeScheduledReminderFire,
  formatTime12h,
  isSnoozeEligibleToFire,
  isWithinFireWindow,
} from './reminderLogic';
import {
  getBrowserNotificationPermission,
  getCurrentBrowserPushEndpoint,
  getPushCapabilities,
  subscribeBrowserPush,
  unsubscribeBrowserPush,
  type BrowserNotificationPermission,
  type PushCapabilities,
} from './webPushClient';

export interface NotificationsState {
  preferences: NotificationPreferences;
  subscriptions: PushSubscriptionRecord[];
  pendingSnoozes: NotificationSnooze[];
  currentEndpoint: string | null;
  permission: BrowserNotificationPermission;
  capabilities: PushCapabilities;
  activeAlerts: ActiveReminderAlert[];
  isLoading: boolean;
  isSaving: boolean;
  error: string | null;
  statusMessage: string | null;
  clearFeedback: () => void;
  refresh: () => Promise<void>;
  updatePreferences: (patch: UpdateNotificationPreferencesInput) => Promise<void>;
  enableNotificationsWithPermission: () => Promise<void>;
  registerCurrentDevice: () => Promise<void>;
  unregisterCurrentDevice: () => Promise<void>;
  toggleSubscription: (sub: PushSubscriptionRecord) => Promise<void>;
  removeSubscription: (id: string) => Promise<void>;
  snoozeAlert: (alert: ActiveReminderAlert, minutes: SnoozeMinutes) => Promise<void>;
  snoozeActivity: (activity: Activity, minutes: SnoozeMinutes) => Promise<void>;
  cancelSnooze: (id: string) => Promise<void>;
  dismissAlert: (id: string) => void;
  sendTestNotification: () => Promise<void>;
  cleanupOnSignOut: () => Promise<void>;
}

const DEFAULT_LOCAL_REPO = new LocalStorageNotificationRepository();

export function useNotifications(
  userId: string | null,
  repository: NotificationRepository = DEFAULT_LOCAL_REPO,
  activities: readonly Activity[] = [],
): NotificationsState {
  const [preferences, setPreferences] = useState<NotificationPreferences>(() =>
    createDefaultNotificationPreferences(userId ?? 'local'),
  );
  const [subscriptions, setSubscriptions] = useState<PushSubscriptionRecord[]>([]);
  const [pendingSnoozes, setPendingSnoozes] = useState<NotificationSnooze[]>([]);
  const [currentEndpoint, setCurrentEndpoint] = useState<string | null>(null);
  const [permission, setPermission] = useState<BrowserNotificationPermission>(() =>
    getBrowserNotificationPermission(),
  );
  const [activeAlerts, setActiveAlerts] = useState<ActiveReminderAlert[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const capabilities = useMemo<PushCapabilities>(() => getPushCapabilities(), []);
  const mountedRef = useRef(true);
  const activitiesRef = useRef<readonly Activity[]>(activities);
  activitiesRef.current = activities;
  const snoozesRef = useRef<NotificationSnooze[]>(pendingSnoozes);
  snoozesRef.current = pendingSnoozes;
  const prefsRef = useRef<NotificationPreferences>(preferences);
  prefsRef.current = preferences;
  const localFiredKeysRef = useRef<Set<string>>(new Set());

  const clearFeedback = useCallback(() => {
    setError(null);
    setStatusMessage(null);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const [loadedPrefs, loadedSubs, loadedSnoozes, endpoint] = await Promise.all([
        repository.getPreferences(),
        repository.listSubscriptions(),
        repository.listPendingSnoozes(),
        getCurrentBrowserPushEndpoint(),
      ]);

      if (!mountedRef.current) return;
      setPreferences(loadedPrefs);
      setSubscriptions(loadedSubs);
      setPendingSnoozes(loadedSnoozes);
      setCurrentEndpoint(endpoint);
      setPermission(getBrowserNotificationPermission());

      // Keep timezone fresh automatically if user already has preferences saved & timezone drifted (e.g. travel/DST)
      const browserTz = detectBrowserTimezone();
      if (loadedPrefs.updatedAt && loadedPrefs.timezone !== browserTz) {
        void repository
          .savePreferences({ timezone: browserTz })
          .then((updated) => {
            if (mountedRef.current) setPreferences(updated);
          })
          .catch(() => {});
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setError(err instanceof Error ? err.message : 'Unable to load notification settings.');
    } finally {
      if (mountedRef.current) setIsLoading(false);
    }
  }, [repository]);

  useEffect(() => {
    mountedRef.current = true;
    localFiredKeysRef.current.clear();
    setActiveAlerts([]);
    setIsLoading(true);
    void refresh();
    return () => {
      mountedRef.current = false;
    };
  }, [repository, userId, refresh]);

  // Realtime sync across devices
  useEffect(() => {
    if (!repository.subscribe) return;
    return repository.subscribe(() => {
      void refresh();
    });
  }, [repository, refresh]);

  // Detect browser permission revocation when returning to tab
  useEffect(() => {
    const syncPermission = () => {
      const nextPerm = getBrowserNotificationPermission();
      setPermission(nextPerm);
    };
    document.addEventListener('visibilitychange', syncPermission);
    window.addEventListener('focus', syncPermission);
    return () => {
      document.removeEventListener('visibilitychange', syncPermission);
      window.removeEventListener('focus', syncPermission);
    };
  }, []);

  const updatePreferences = useCallback(
    async (patch: UpdateNotificationPreferencesInput) => {
      setError(null);
      setStatusMessage(null);
      setIsSaving(true);
      try {
        const updated = await repository.savePreferences({
          ...patch,
          timezone: patch.timezone ?? detectBrowserTimezone(),
        });
        if (mountedRef.current) {
          setPreferences(updated);
        }
      } catch (err) {
        if (mountedRef.current) {
          setError(
            err instanceof Error ? err.message : 'Unable to save notification preferences.',
          );
        }
        throw err;
      } finally {
        if (mountedRef.current) setIsSaving(false);
      }
    },
    [repository],
  );

  const registerCurrentDevice = useCallback(async () => {
    setError(null);
    setStatusMessage(null);
    setIsSaving(true);
    try {
      const currentPerm = getBrowserNotificationPermission();
      setPermission(currentPerm);

      if (currentPerm === 'unsupported') {
        throw new Error('This browser does not support notifications.');
      }
      if (currentPerm === 'denied') {
        throw new Error(
          'Notification permission is blocked in your browser. Allow notifications for DailyFlow in browser site settings first.',
        );
      }

      if (currentPerm === 'default') {
        const requested = await Notification.requestPermission();
        setPermission(requested);
        if (requested !== 'granted') {
          throw new Error(
            'Notification permission was not granted. You can enable it anytime from Settings.',
          );
        }
      }

      if (!capabilities.canUseBackgroundPush) {
        throw new Error(
          capabilities.unsupportedReason ??
            'Background push is unavailable in this environment.',
        );
      }

      const subPayload = await subscribeBrowserPush();
      const saved = await repository.registerSubscription(subPayload);
      if (!mountedRef.current) return;

      setCurrentEndpoint(saved.endpoint);
      setSubscriptions((prev) => {
        const exists = prev.some((s) => s.id === saved.id);
        return exists ? prev.map((s) => (s.id === saved.id ? saved : s)) : [saved, ...prev];
      });
      setStatusMessage(`Registered "${saved.deviceLabel}" for push notifications.`);
    } catch (err) {
      if (mountedRef.current) {
        setError(err instanceof Error ? err.message : 'Unable to register device.');
      }
    } finally {
      if (mountedRef.current) setIsSaving(false);
    }
  }, [capabilities, repository]);

  const enableNotificationsWithPermission = useCallback(async () => {
    setError(null);
    setStatusMessage(null);
    setIsSaving(true);
    try {
      const currentPerm = getBrowserNotificationPermission();
      setPermission(currentPerm);

      if (currentPerm === 'default' && typeof Notification !== 'undefined') {
        const result = await Notification.requestPermission();
        setPermission(result);
        if (result === 'denied') {
          setError(
            'Browser notifications were blocked. In-app reminders are enabled; you can allow browser notifications anytime in site settings.',
          );
        }
      }

      const updated = await repository.savePreferences({
        notificationsEnabled: true,
        timezone: detectBrowserTimezone(),
      });
      if (mountedRef.current) {
        setPreferences(updated);
      }

      // Automatically register Web Push subscription if permission granted & VAPID configured
      if (getBrowserNotificationPermission() === 'granted' && capabilities.canUseBackgroundPush) {
        try {
          const subPayload = await subscribeBrowserPush();
          const saved = await repository.registerSubscription(subPayload);
          if (mountedRef.current) {
            setCurrentEndpoint(saved.endpoint);
            setSubscriptions((prev) => {
              const exists = prev.some((s) => s.id === saved.id);
              return exists
                ? prev.map((s) => (s.id === saved.id ? saved : s))
                : [saved, ...prev];
            });
            setStatusMessage('Notifications enabled and this device is registered for push.');
          }
        } catch {
          if (mountedRef.current) {
            setStatusMessage(
              'Notifications enabled. Register this device in Device Management when ready for background push.',
            );
          }
        }
      } else if (mountedRef.current) {
        setStatusMessage('Notifications enabled.');
      }
    } catch (err) {
      if (mountedRef.current) {
        setError(err instanceof Error ? err.message : 'Unable to enable notifications.');
      }
    } finally {
      if (mountedRef.current) setIsSaving(false);
    }
  }, [capabilities.canUseBackgroundPush, repository]);

  const unregisterCurrentDevice = useCallback(async () => {
    setError(null);
    setStatusMessage(null);
    setIsSaving(true);
    try {
      const endpoint = (await unsubscribeBrowserPush()) ?? currentEndpoint;
      if (endpoint) {
        await repository.deactivateEndpoint(endpoint);
      }
      if (!mountedRef.current) return;
      setCurrentEndpoint(null);
      setSubscriptions((prev) => prev.filter((s) => s.endpoint !== endpoint));
      setStatusMessage('Unregistered this device from push notifications.');
    } catch (err) {
      if (mountedRef.current) {
        setError(err instanceof Error ? err.message : 'Unable to unregister device.');
      }
    } finally {
      if (mountedRef.current) setIsSaving(false);
    }
  }, [currentEndpoint, repository]);

  const toggleSubscription = useCallback(
    async (sub: PushSubscriptionRecord) => {
      setError(null);
      setIsSaving(true);
      try {
        const updated = await repository.setSubscriptionActive(sub.id, !sub.isActive);
        if (mountedRef.current) {
          setSubscriptions((prev) => prev.map((s) => (s.id === sub.id ? updated : s)));
        }
      } catch (err) {
        if (mountedRef.current) {
          setError(err instanceof Error ? err.message : 'Unable to update device status.');
        }
      } finally {
        if (mountedRef.current) setIsSaving(false);
      }
    },
    [repository],
  );

  const removeSubscription = useCallback(
    async (id: string) => {
      setError(null);
      setIsSaving(true);
      try {
        const target = subscriptions.find((s) => s.id === id);
        if (target && target.endpoint === currentEndpoint) {
          await unsubscribeBrowserPush();
          if (mountedRef.current) setCurrentEndpoint(null);
        }
        await repository.removeSubscription(id);
        if (mountedRef.current) {
          setSubscriptions((prev) => prev.filter((s) => s.id !== id));
          setStatusMessage('Device removed.');
        }
      } catch (err) {
        if (mountedRef.current) {
          setError(err instanceof Error ? err.message : 'Unable to remove device.');
        }
      } finally {
        if (mountedRef.current) setIsSaving(false);
      }
    },
    [currentEndpoint, repository, subscriptions],
  );

  const dismissAlert = useCallback((id: string) => {
    setActiveAlerts((prev) => prev.filter((a) => a.id !== id));
  }, []);

  const snoozeActivity = useCallback(
    async (activity: Activity, minutes: SnoozeMinutes) => {
      setError(null);
      const created = await repository.createSnooze({
        activityKind: activity.kind,
        activityId: activity.id,
        activityTitle: activity.title,
        activityDate: activity.date,
        snoozeMinutes: minutes,
      });
      if (mountedRef.current) {
        setPendingSnoozes((prev) => [
          ...prev.filter((s) => s.activityId !== activity.id),
          created,
        ]);
      }
    },
    [repository],
  );

  const snoozeAlert = useCallback(
    async (alert: ActiveReminderAlert, minutes: SnoozeMinutes) => {
      setError(null);
      if (alert.activityId && alert.activityKind) {
        const created = await repository.createSnooze({
          activityKind: alert.activityKind,
          activityId: alert.activityId,
          activityTitle: alert.title,
          activityDate: alert.date,
          snoozeMinutes: minutes,
        });
        if (mountedRef.current) {
          setPendingSnoozes((prev) => [
            ...prev.filter((s) => s.activityId !== alert.activityId),
            created,
          ]);
        }
      }
      dismissAlert(alert.id);
    },
    [dismissAlert, repository],
  );

  const cancelSnooze = useCallback(
    async (id: string) => {
      setError(null);
      try {
        await repository.cancelSnooze(id);
        if (mountedRef.current) {
          setPendingSnoozes((prev) => prev.filter((s) => s.id !== id));
        }
      } catch (err) {
        if (mountedRef.current) {
          setError(err instanceof Error ? err.message : 'Unable to cancel snooze.');
        }
      }
    },
    [repository],
  );

  const sendTestNotification = useCallback(async () => {
    setError(null);
    setStatusMessage(null);
    const todayIso = format(startOfDay(new Date()), 'yyyy-MM-dd');

    // Attempt live server-side Web Push test if signed in & device registered
    if (supabase && userId && subscriptions.some((s) => s.isActive)) {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        if (token) {
          const { data, error: fnErr } = await supabase.functions.invoke('send-reminders', {
            body: { mode: 'test' },
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!fnErr && data && typeof data === 'object' && (data as { sent?: number }).sent) {
            setStatusMessage(
              `Sent live Web Push test notification to ${(data as { sent: number }).sent} device(s).`,
            );
            return;
          }
        }
      } catch {
        // Fall through cleanly to local browser/in-app preview notification
      }
    }

    // Local browser Notification API + in-app alert preview
    const alertId = `test-${Date.now()}`;
    setActiveAlerts((prev) => [
      {
        id: alertId,
        idempotencyKey: alertId,
        type: 'scheduled',
        title: 'DailyFlow Test Reminder',
        body: 'In-app reminders are active. Deploy the Supabase Edge Function + VAPID keys for closed-app background push.',
        date: todayIso,
        firedAt: new Date().toISOString(),
      },
      ...prev.slice(0, 3),
    ]);

    if (getBrowserNotificationPermission() === 'granted') {
      try {
        const reg = await navigator.serviceWorker?.getRegistration();
        if (reg) {
          await reg.showNotification('DailyFlow Test Reminder', {
            body: 'Browser notifications are working on this device.',
            icon: '/icons/icon-192.png',
            badge: '/icons/icon-192.png',
            tag: 'dailyflow-test',
            data: { url: `/app?date=${todayIso}` },
          });
        } else {
          new Notification('DailyFlow Test Reminder', {
            body: 'Browser notifications are working on this device.',
            icon: '/icons/icon-192.png',
          });
        }
        setStatusMessage('Sent browser test notification.');
        return;
      } catch {
        // In-app alert already shown
      }
    }

    setStatusMessage('Displayed in-app test reminder.');
  }, [subscriptions, userId]);

  const cleanupOnSignOut = useCallback(async () => {
    try {
      const endpoint = (await unsubscribeBrowserPush()) ?? currentEndpoint;
      if (endpoint) {
        await repository.deactivateEndpoint(endpoint);
      }
      if (mountedRef.current) {
        setCurrentEndpoint(null);
        setSubscriptions([]);
        setPendingSnoozes([]);
        setActiveAlerts([]);
      }
    } catch {
      // Never block sign-out on push cleanup error
    }
  }, [currentEndpoint, repository]);

  // Foreground reminder evaluator (runs lightly every 30s ONLY when tab is open & enabled)
  useEffect(() => {
    if (!preferences.notificationsEnabled) return;

    const deliverAlert = async (alert: Omit<ActiveReminderAlert, 'id' | 'firedAt'>) => {
      if (localFiredKeysRef.current.has(alert.idempotencyKey)) return;
      localFiredKeysRef.current.add(alert.idempotencyKey);

      const claimed = await repository.claimDelivery({
        idempotencyKey: alert.idempotencyKey,
        notificationType: alert.type,
        activityId: alert.activityId,
        scheduledFor: new Date().toISOString(),
        channel: 'in_app',
      });
      if (!claimed || !mountedRef.current) return;

      const fullAlert: ActiveReminderAlert = {
        ...alert,
        id: `${alert.idempotencyKey}-${Date.now()}`,
        firedAt: new Date().toISOString(),
      };

      setActiveAlerts((prev) => [fullAlert, ...prev.slice(0, 4)]);

      if (getBrowserNotificationPermission() === 'granted') {
        try {
          const url = alert.activityId
            ? `/app?date=${alert.date}&activity=${alert.activityId}&kind=${alert.activityKind ?? 'scheduled'}`
            : `/app?date=${alert.date}`;
          const reg = await navigator.serviceWorker?.getRegistration();
          if (reg) {
            await reg.showNotification(alert.title, {
              body: alert.body,
              icon: '/icons/icon-192.png',
              badge: '/icons/icon-192.png',
              tag: alert.idempotencyKey,
              data: { url, date: alert.date, activityId: alert.activityId },
            });
          } else {
            new Notification(alert.title, {
              body: alert.body,
              icon: '/icons/icon-192.png',
              tag: alert.idempotencyKey,
            });
          }
        } catch {
          // In-app toast remains visible
        }
      }
    };

    const evaluateDueReminders = async () => {
      const prefs = prefsRef.current;
      if (!prefs.notificationsEnabled) return;

      const now = new Date();
      const nowMs = now.getTime();
      const todayIso: ISODateString = format(startOfDay(now), 'yyyy-MM-dd');
      const list = activitiesRef.current;
      const byId = new Map(list.map((a) => [a.id, a]));

      // 1. Due Scheduled & Flexible (including recurring) reminders
      for (const activity of list) {
        if (activity.completed) continue;

        if (activity.kind === 'scheduled') {
          const fire = computeScheduledReminderFire(activity);
          if (!fire || !isWithinFireWindow(fire.fireAt, nowMs)) continue;

          const key = buildScheduledIdempotencyKey(activity.id, fire.date, fire.time);
          await deliverAlert({
            idempotencyKey: key,
            type: 'scheduled',
            title: activity.title,
            body: `Scheduled at ${formatTime12h(activity.startTime)}${activity.location ? ` · ${activity.location}` : ''}`,
            date: activity.date,
            activityId: activity.id,
            activityKind: 'scheduled',
          });
        } else if (activity.status === 'active') {
          const fire = computeFlexibleReminderFire(activity);
          if (!fire || !isWithinFireWindow(fire.fireAt, nowMs)) continue;

          const key = buildFlexibleIdempotencyKey(activity.id, fire.date, fire.time);
          await deliverAlert({
            idempotencyKey: key,
            type: 'flexible',
            title: activity.title,
            body: `Flexible task reminder (${formatTime12h(fire.time)})`,
            date: activity.date,
            activityId: activity.id,
            activityKind: 'flexible',
          });
        }
      }

      // 2. Due Snoozed reminders
      for (const snooze of snoozesRef.current) {
        if (!isSnoozeEligibleToFire(snooze, byId, nowMs)) continue;
        const key = buildSnoozeIdempotencyKey(snooze.id);
        await repository.markSnoozeSent(snooze.id);
        if (mountedRef.current) {
          setPendingSnoozes((prev) => prev.filter((s) => s.id !== snooze.id));
        }
        await deliverAlert({
          idempotencyKey: key,
          type: 'snooze',
          title: snooze.activityTitle,
          body: `Snoozed reminder (${snooze.snoozeMinutes}m later)`,
          date: snooze.activityDate,
          activityId: snooze.activityId,
          activityKind: snooze.activityKind,
        });
      }

      // 3. Due Daily Agenda
      if (prefs.dailyAgendaEnabled && prefs.dailyAgendaTime) {
        const agendaFireAt = buildLocalDateTime(todayIso, prefs.dailyAgendaTime);
        if (agendaFireAt && isWithinFireWindow(agendaFireAt, nowMs, 30 * 60 * 1000)) {
          const agendaKey = buildDailyAgendaIdempotencyKey(todayIso, prefs.dailyAgendaTime);
          const summary = buildDailyAgendaSummary(
            list,
            todayIso,
            prefs.dailyAgendaIncludeOverdue,
          );
          await deliverAlert({
            idempotencyKey: agendaKey,
            type: 'daily_agenda',
            title: summary.title,
            body: summary.body,
            date: todayIso,
          });
        }
      }
    };

    void evaluateDueReminders();
    const interval = window.setInterval(() => {
      void evaluateDueReminders();
    }, 30_000);

    return () => window.clearInterval(interval);
  }, [preferences.notificationsEnabled, repository]);

  return {
    preferences,
    subscriptions,
    pendingSnoozes,
    currentEndpoint,
    permission,
    capabilities,
    activeAlerts,
    isLoading,
    isSaving,
    error,
    statusMessage,
    clearFeedback,
    refresh,
    updatePreferences,
    enableNotificationsWithPermission,
    registerCurrentDevice,
    unregisterCurrentDevice,
    toggleSubscription,
    removeSubscription,
    snoozeAlert,
    snoozeActivity,
    cancelSnooze,
    dismissAlert,
    sendTestNotification,
    cleanupOnSignOut,
  };
}
