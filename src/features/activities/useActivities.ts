import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { format, parseISO, subDays } from 'date-fns';
import { localActivityRepository, type ActivityRepository } from '@/services';
import type {
  Activity,
  CreateActivityInput,
  DailyNote,
  FlexibleTask,
  ISODateString,
  RecurringTaskSeries,
  RolloverDecisionAction,
  UpdateActivityInput,
  UpdateRecurringSeriesInput,
} from '@/types/activity';
import { isEligibleForRollover } from './rolloverLogic';

export interface ActivitiesState {
  activities: Activity[];
  dailyNotes: Record<ISODateString, DailyNote>;
  recurringSeries: RecurringTaskSeries[];
  seriesById: Map<string, RecurringTaskSeries>;
  pendingRolloverTasks: FlexibleTask[];
  isLoading: boolean;
  isSyncing: boolean;
  isOnline: boolean;
  syncError: string | null;
  clearSyncError: () => void;
  refresh: () => Promise<void>;
  createActivity: (input: CreateActivityInput) => Promise<Activity | null>;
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
  // M7.1 Recurring flexible-task operations
  updateRecurringSeries: (
    seriesId: string,
    patch: UpdateRecurringSeriesInput,
    scope: 'future_occurrences' | 'all_incomplete',
    fromDate: ISODateString,
  ) => Promise<void>;
  skipRecurringOccurrence: (taskId: string) => Promise<void>;
  stopRecurringSeries: (
    seriesId: string,
    deleteFutureIncomplete: boolean,
    fromDate: ISODateString,
  ) => Promise<void>;
  deleteRecurringSeries: (
    seriesId: string,
    deleteFutureIncomplete: boolean,
    fromDate: ISODateString,
  ) => Promise<void>;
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
  windowStartIso: ISODateString,
  windowEndIso: ISODateString,
  repository: ActivityRepository = localActivityRepository,
): ActivitiesState {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [dailyNotes, setDailyNotes] = useState<Record<ISODateString, DailyNote>>({});
  const [recurringSeries, setRecurringSeries] = useState<RecurringTaskSeries[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const mountedRef = useRef(true);
  const lastMaterializedKeyRef = useRef<string>('');

  // Extend start back 7 days from today so missed recurring days since series.startDate
  // naturally enter manual rollover without ever generating before series.startDate.
  const effectiveWindowStart = useMemo(() => {
    const recentPast = format(subDays(parseISO(todayIso), 7), 'yyyy-MM-dd');
    return windowStartIso < recentPast ? windowStartIso : recentPast;
  }, [todayIso, windowStartIso]);

  const effectiveWindowEnd = useMemo(
    () => (windowEndIso > todayIso ? windowEndIso : todayIso),
    [todayIso, windowEndIso],
  );

  const mergeCreatedTasks = useCallback((created: FlexibleTask[]) => {
    if (created.length === 0) return;
    setActivities((prev) => {
      const existingIds = new Set(prev.map((a) => a.id));
      const novel = created.filter((t) => !existingIds.has(t.id));
      return novel.length > 0 ? [...prev, ...novel] : prev;
    });
  }, []);

  const refresh = useCallback(async () => {
    setIsSyncing(true);
    try {
      const [loadedActivities, loadedNotes, loadedSeries] = await Promise.all([
        repository.listAll(),
        repository.listDailyNotes(),
        repository.listRecurringSeries(),
      ]);
      if (!mountedRef.current) return;
      setActivities(loadedActivities);
      setDailyNotes(loadedNotes);
      setRecurringSeries(loadedSeries);
      setSyncError(null);

      // Idempotently materialize any missing recurring occurrences for the current window
      if (loadedSeries.some((s) => s.isActive)) {
        const newlyCreated = await repository.ensureRecurringOccurrences(
          effectiveWindowStart,
          effectiveWindowEnd,
        );
        if (mountedRef.current && newlyCreated.length > 0) {
          mergeCreatedTasks(newlyCreated);
        }
      }
    } catch (err) {
      if (!mountedRef.current) return;
      setSyncError(formatSyncError(err));
    } finally {
      if (mountedRef.current) {
        setIsLoading(false);
        setIsSyncing(false);
      }
    }
  }, [repository, effectiveWindowStart, effectiveWindowEnd, mergeCreatedTasks]);

  // Initial load + reload when repository switches
  useEffect(() => {
    mountedRef.current = true;
    lastMaterializedKeyRef.current = '';
    setIsLoading(true);
    void refresh();

    return () => {
      mountedRef.current = false;
    };
  }, [repository]);

  // Materialize recurring occurrences whenever user navigates to a new date window
  useEffect(() => {
    if (isLoading) return;
    if (!recurringSeries.some((s) => s.isActive)) return;

    const key = `${effectiveWindowStart}|${effectiveWindowEnd}|${recurringSeries.length}`;
    if (lastMaterializedKeyRef.current === key) return;
    lastMaterializedKeyRef.current = key;

    let active = true;
    repository
      .ensureRecurringOccurrences(effectiveWindowStart, effectiveWindowEnd)
      .then((created) => {
        if (active && created.length > 0) {
          mergeCreatedTasks(created);
        }
      })
      .catch((err) => {
        if (active) setSyncError(formatSyncError(err));
      });

    return () => {
      active = false;
    };
  }, [
    isLoading,
    recurringSeries,
    effectiveWindowStart,
    effectiveWindowEnd,
    repository,
    mergeCreatedTasks,
  ]);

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

  const seriesById = useMemo(
    () => new Map(recurringSeries.map((s) => [s.id, s])),
    [recurringSeries],
  );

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
        if (input.kind === 'flexible' && input.recurrence) {
          const { series, createdOccurrences } = await repository.createRecurringSeries(
            input,
            effectiveWindowStart,
            effectiveWindowEnd,
          );
          setRecurringSeries((prev) =>
            prev.some((s) => s.id === series.id)
              ? prev.map((s) => (s.id === series.id ? series : s))
              : [...prev, series],
          );
          mergeCreatedTasks(createdOccurrences);
          return createdOccurrences[0] ?? null;
        }

        const created = await repository.create(input);
        setActivities((prev) =>
          prev.some((item) => item.id === created.id)
            ? prev.map((item) => (item.id === created.id ? created : item))
            : [...prev, created],
        );
        return created;
      }),
    [repository, runMutation, effectiveWindowStart, effectiveWindowEnd, mergeCreatedTasks],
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
      const nextCompleted = !activity.completed;
      const optimisticCompletedAt = nextCompleted ? new Date().toISOString() : undefined;

      // Optimistic immediate UI update so completed tasks move to the bottom instantly
      setActivities((prev) =>
        prev.map((item) =>
          item.id === activity.id
            ? {
                ...item,
                completed: nextCompleted,
                completedAt: optimisticCompletedAt,
              }
            : item,
        ),
      );

      try {
        await runMutation(async () => {
          const updated = await repository.update(activity.id, {
            completed: nextCompleted,
            completedAt: optimisticCompletedAt ?? null,
          });
          setActivities((prev) =>
            prev.map((item) => (item.id === activity.id ? updated : item)),
          );
        });
      } catch {
        // Roll back optimistic state cleanly if cloud write fails
        setActivities((prev) =>
          prev.map((item) => (item.id === activity.id ? activity : item)),
        );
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

  const updateRecurringSeries = useCallback(
    async (
      seriesId: string,
      patch: UpdateRecurringSeriesInput,
      scope: 'future_occurrences' | 'all_incomplete',
      fromDate: ISODateString,
    ) =>
      runMutation(async () => {
        const result = await repository.updateRecurringSeries(
          seriesId,
          patch,
          scope,
          fromDate,
        );
        setRecurringSeries((prev) =>
          prev.map((s) => (s.id === seriesId ? result.series : s)),
        );

        const removedSet = new Set(result.removedTaskIds);
        const updatedById = new Map(result.updatedTasks.map((t) => [t.id, t]));
        setActivities((prev) =>
          prev
            .filter((item) => !removedSet.has(item.id))
            .map((item) => updatedById.get(item.id) ?? item),
        );

        // Immediately materialize any newly added weekdays inside the visible window
        if (result.series.isActive) {
          const created = await repository.ensureRecurringOccurrences(
            effectiveWindowStart,
            effectiveWindowEnd,
          );
          mergeCreatedTasks(created);
        }
      }),
    [repository, runMutation, effectiveWindowStart, effectiveWindowEnd, mergeCreatedTasks],
  );

  const skipRecurringOccurrence = useCallback(
    async (taskId: string) =>
      runMutation(async () => {
        const updated = await repository.skipRecurringOccurrence(taskId);
        setActivities((prev) => prev.map((item) => (item.id === taskId ? updated : item)));
      }),
    [repository, runMutation],
  );

  const stopRecurringSeries = useCallback(
    async (
      seriesId: string,
      deleteFutureIncomplete: boolean,
      fromDate: ISODateString,
    ) =>
      runMutation(async () => {
        const res = await repository.stopRecurringSeries(seriesId, {
          deleteFutureIncomplete,
          fromDate,
        });
        setRecurringSeries((prev) =>
          prev.map((s) => (s.id === seriesId ? { ...s, isActive: false } : s)),
        );
        if (res.removedTaskIds.length > 0) {
          const removedSet = new Set(res.removedTaskIds);
          setActivities((prev) => prev.filter((item) => !removedSet.has(item.id)));
        }
      }),
    [repository, runMutation],
  );

  const deleteRecurringSeries = useCallback(
    async (
      seriesId: string,
      deleteFutureIncomplete: boolean,
      fromDate: ISODateString,
    ) =>
      runMutation(async () => {
        const res = await repository.deleteRecurringSeries(seriesId, {
          deleteFutureIncomplete,
          fromDate,
        });
        setRecurringSeries((prev) => prev.filter((s) => s.id !== seriesId));
        const removedSet = new Set(res.removedTaskIds);
        setActivities((prev) =>
          prev
            .filter((item) => !removedSet.has(item.id))
            .map((item) =>
              item.kind === 'flexible' && item.recurrenceSeriesId === seriesId
                ? { ...item, recurrenceSeriesId: undefined }
                : item,
            ),
        );
      }),
    [repository, runMutation],
  );

  return {
    activities,
    dailyNotes,
    recurringSeries,
    seriesById,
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
    updateRecurringSeries,
    skipRecurringOccurrence,
    stopRecurringSeries,
    deleteRecurringSeries,
  };
}
