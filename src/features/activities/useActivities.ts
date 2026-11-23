import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { localActivityRepository, type ActivityRepository } from '@/services';
import type {
  Activity,
  CreateActivityInput,
  DailyNote,
  FlexibleTask,
  ISODateString,
  RolloverDecisionAction,
  UpdateActivityInput,
} from '@/types/activity';
import { isEligibleForRollover } from './rolloverLogic';

export interface ActivitiesState {
  activities: Activity[];
  dailyNotes: Record<ISODateString, DailyNote>;
  pendingRolloverTasks: FlexibleTask[];
  isLoading: boolean;
  isSyncing: boolean;
  isOnline: boolean;
  syncError: string | null;
  clearSyncError: () => void;
  refresh: () => Promise<void>;
  createActivity: (input: CreateActivityInput) => Promise<Activity>;
  updateActivity: (id: string, patch: UpdateActivityInput) => Promise<Activity>;
  deleteActivity: (id: string) => Promise<void>;
  toggleActivityComplete: (activity: Activity) => Promise<void>;
  resolveRolloverTask: (
    taskId: string,
    action: RolloverDecisionAction,
    targetDate?: ISODateString,
  ) => Promise<void>;
  moveFlexibleTask: (
    taskId: string,
    targetDate: ISODateString,
    targetIndex: number,
  ) => Promise<void>;
  saveDailyNote: (date: ISODateString, content: string) => Promise<void>;
}

function formatSyncError(err: unknown): string {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return 'You appear to be offline. Reconnect to save and sync changes.';
  }
  if (err instanceof Error) {
    if (err.message.toLowerCase().includes('failed to fetch')) {
      return 'Network error: unable to reach Supabase. Check your connection and retry.';
    }
    return err.message;
  }
  return 'Sync failed. Please try again.';
}

export function useActivities(
  todayIso: ISODateString,
  repository: ActivityRepository = localActivityRepository,
): ActivitiesState {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [dailyNotes, setDailyNotes] = useState<Record<ISODateString, DailyNote>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const mountedRef = useRef(true);

  const refresh = useCallback(async () => {
    setIsSyncing(true);
    try {
      const [loadedActivities, loadedNotes] = await Promise.all([
        repository.listAll(),
        repository.listDailyNotes(),
      ]);
      if (!mountedRef.current) return;
      setActivities(loadedActivities);
      setDailyNotes(loadedNotes);
      setSyncError(null);
    } catch (err) {
      if (!mountedRef.current) return;
      setSyncError(formatSyncError(err));
    } finally {
      if (mountedRef.current) {
        setIsLoading(false);
        setIsSyncing(false);
      }
    }
  }, [repository]);

  // Initial load + reload when repository switches (e.g., user signs in/out)
  useEffect(() => {
    mountedRef.current = true;
    setIsLoading(true);
    void refresh();

    return () => {
      mountedRef.current = false;
    };
  }, [refresh]);

  // Supabase Realtime multi-device sync subscription
  useEffect(() => {
    if (!repository.subscribe) return;
    return repository.subscribe(() => {
      void refresh();
    });
  }, [repository, refresh]);

  // Network reconnection & tab focus refresh
  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void refresh();
    };
    const handleOffline = () => {
      setIsOnline(false);
      setSyncError('You are offline. Changes cannot be synced until you reconnect.');
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        void refresh();
      }
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [refresh]);

  const pendingRolloverTasks = useMemo(
    () =>
      activities
        .filter((item): item is FlexibleTask => isEligibleForRollover(item, todayIso))
        .sort((a, b) => {
          const dateCmp = a.date.localeCompare(b.date);
          return dateCmp !== 0 ? dateCmp : a.position - b.position;
        }),
    [activities, todayIso],
  );

  const runMutation = useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    setSyncError(null);
    try {
      return await fn();
    } catch (err) {
      const msg = formatSyncError(err);
      setSyncError(msg);
      throw new Error(msg);
    }
  }, []);

  const createActivity = useCallback(
    async (input: CreateActivityInput) =>
      runMutation(async () => {
        const created = await repository.create(input);
        setActivities((prev) =>
          prev.some((item) => item.id === created.id)
            ? prev.map((item) => (item.id === created.id ? created : item))
            : [...prev, created],
        );
        return created;
      }),
    [repository, runMutation],
  );

  const updateActivity = useCallback(
    async (id: string, patch: UpdateActivityInput) =>
      runMutation(async () => {
        const updated = await repository.update(id, patch);
        setActivities((prev) => prev.map((item) => (item.id === id ? updated : item)));
        return updated;
      }),
    [repository, runMutation],
  );

  const deleteActivity = useCallback(
    async (id: string) =>
      runMutation(async () => {
        await repository.remove(id);
        setActivities((prev) => prev.filter((item) => item.id !== id));
      }),
    [repository, runMutation],
  );

  const toggleActivityComplete = useCallback(
    async (activity: Activity) => {
      try {
        await runMutation(async () => {
          const updated = await repository.update(activity.id, {
            completed: !activity.completed,
          });
          setActivities((prev) =>
            prev.map((item) => (item.id === activity.id ? updated : item)),
          );
        });
      } catch {
        // Error surfaced cleanly via syncError banner
      }
    },
    [repository, runMutation],
  );

  const resolveRolloverTask = useCallback(
    async (
      taskId: string,
      action: RolloverDecisionAction,
      targetDate?: ISODateString,
    ) =>
      runMutation(async () => {
        const updated = await repository.applyRolloverDecision(taskId, {
          action,
          today: todayIso,
          targetDate,
        });
        setActivities((prev) => prev.map((item) => (item.id === taskId ? updated : item)));
      }),
    [repository, todayIso, runMutation],
  );

  const moveFlexibleTask = useCallback(
    async (taskId: string, targetDate: ISODateString, targetIndex: number) => {
      try {
        await runMutation(async () => {
          const updatedTasks = await repository.moveFlexibleTask(
            taskId,
            targetDate,
            targetIndex,
          );
          if (updatedTasks.length === 0) return;

          const updatedById = new Map(updatedTasks.map((t) => [t.id, t]));
          setActivities((prev) => prev.map((item) => updatedById.get(item.id) ?? item));
        });
      } catch {
        // Re-sync cleanly on conflict/error
        if (navigator.onLine) {
          void refresh();
        }
      }
    },
    [repository, runMutation, refresh],
  );

  const saveDailyNote = useCallback(
    async (date: ISODateString, content: string) =>
      runMutation(async () => {
        const saved = await repository.saveDailyNote(date, content);
        setDailyNotes((prev) => {
          const next = { ...prev };
          if (saved) {
            next[date] = saved;
          } else {
            delete next[date];
          }
          return next;
        });
      }),
    [repository, runMutation],
  );

  return {
    activities,
    dailyNotes,
    pendingRolloverTasks,
    isLoading,
    isSyncing,
    isOnline,
    syncError,
    clearSyncError: useCallback(() => setSyncError(null), []),
    refresh,
    createActivity,
    updateActivity,
    deleteActivity,
    toggleActivityComplete,
    resolveRolloverTask,
    moveFlexibleTask,
    saveDailyNote,
  };
}
