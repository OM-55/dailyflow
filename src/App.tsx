import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarDays,
  CloudOff,
  CloudUpload,
  Loader2,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { Button } from '@/components/ui';
import { ActivityModal } from '@/features/activities/ActivityModal';
import { DailyNoteModal } from '@/features/activities/DailyNoteModal';
import { RolloverReviewModal } from '@/features/activities/RolloverReviewModal';
import { useActivities } from '@/features/activities/useActivities';
import { AuthScreen } from '@/features/auth/AuthScreen';
import { useAuth } from '@/features/auth/useAuth';
import { CalendarGrid } from '@/features/calendar/CalendarGrid';
import { CalendarHeader } from '@/features/calendar/CalendarHeader';
import { toISODate } from '@/features/calendar/dateUtils';
import { useCalendarState } from '@/features/calendar/useCalendarState';
import { MigrationModal } from '@/features/migration/MigrationModal';
import {
  inspectLocalData,
  migrateLocalDataToCloud,
  type LocalDataSummary,
} from '@/features/migration/localMigrationService';
import { MobileCalendarSheet } from '@/features/sidebar/MobileCalendarSheet';
import { Sidebar } from '@/features/sidebar/Sidebar';
import { supabase } from '@/lib/supabaseClient';
import { createActivityRepository } from '@/services';
import type { Activity, ISODateString } from '@/types/activity';
import type { ThemeMode } from '@/types/calendar';

interface WorkspaceProps {
  userId: string | null;
  userEmail: string | null;
  isCloudMode: boolean;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onSignOut?: () => void;
}

function CalendarWorkspace({
  userId,
  userEmail,
  isCloudMode,
  theme,
  onToggleTheme,
  onSignOut,
}: WorkspaceProps) {
  const [mobileCalendarOpen, setMobileCalendarOpen] = useState(false);
  const [activeMobileIso, setActiveMobileIso] = useState<string | undefined>(undefined);

  const calendar = useCalendarState(5);
  const todayIso = toISODate(calendar.today);

  const repository = useMemo(() => createActivityRepository(userId), [userId]);
  const activitiesState = useActivities(todayIso, repository);

  // Activity create / edit modal state
  const [activityModalOpen, setActivityModalOpen] = useState(false);
  const [activityModalDate, setActivityModalDate] = useState<ISODateString>(todayIso);
  const [editingActivity, setEditingActivity] = useState<Activity | null>(null);

  // Manual rollover review modal state
  const [rolloverModalOpen, setRolloverModalOpen] = useState(false);

  // Daily note modal state
  const [dailyNoteDate, setDailyNoteDate] = useState<ISODateString | null>(null);

  // LocalStorage -> Supabase migration detection
  const [localData, setLocalData] = useState<LocalDataSummary>(() =>
    isCloudMode ? inspectLocalData() : {
      activities: [],
      dailyNotes: {},
      scheduledCount: 0,
      flexibleCount: 0,
      notesCount: 0,
      totalCount: 0,
      hasData: false,
    },
  );
  const [migrationBannerDismissed, setMigrationBannerDismissed] = useState(false);
  const [migrationModalOpen, setMigrationModalOpen] = useState(false);

  const handleOpenCreateModal = (date?: ISODateString) => {
    setEditingActivity(null);
    setActivityModalDate(date ?? toISODate(calendar.startDate));
    setActivityModalOpen(true);
  };

  const handleOpenEditModal = (activity: Activity) => {
    setEditingActivity(activity);
    setActivityModalDate(activity.date);
    setActivityModalOpen(true);
  };

  const handleSelectMobileDayCard = (isoDate: string) => {
    setActiveMobileIso(isoDate);
    const el = document.getElementById(`day-${isoDate}`);
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleConfirmMigration = async () => {
    if (!supabase || !userId) {
      throw new Error('Sign in to Supabase before migrating local data.');
    }
    const result = await migrateLocalDataToCloud(supabase, userId);
    setLocalData(inspectLocalData());
    await activitiesState.refresh();
    return result;
  };

  const pendingCount = activitiesState.pendingRolloverTasks.length;

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-canvas text-ink-primary overflow-x-clip transition-colors duration-200">
      {/* Desktop Left Sidebar */}
      <Sidebar
        calendar={calendar}
        userEmail={userEmail}
        isCloudMode={isCloudMode}
        isOnline={activitiesState.isOnline}
        onSignOut={onSignOut}
      />

      {/* Main Calendar Workspace */}
      <div className="flex min-h-screen flex-1 min-w-0 w-full flex-col">
        <CalendarHeader
          calendar={calendar}
          theme={theme}
          pendingRolloverCount={pendingCount}
          onToggleTheme={onToggleTheme}
          onAddActivity={() => handleOpenCreateModal()}
          onOpenRolloverReview={() => setRolloverModalOpen(true)}
          onOpenMobileCalendar={() => setMobileCalendarOpen(true)}
          onSelectMobileDayCard={handleSelectMobileDayCard}
          activeMobileIso={activeMobileIso}
          onSignOut={onSignOut}
        />

        {/* Offline / Cloud Sync Error Banner */}
        {(!activitiesState.isOnline || activitiesState.syncError) && (
          <div
            role="alert"
            data-testid="sync-error-banner"
            className="w-full border-b border-danger-border bg-danger-soft px-3 py-2.5 sm:px-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-danger">
                {!activitiesState.isOnline ? (
                  <CloudOff className="h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="h-4 w-4 shrink-0" />
                )}
                <span>
                  {activitiesState.syncError ??
                    'You are currently offline. Changes cannot be synced until you reconnect.'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void activitiesState.refresh()}
                  className="border-danger-border bg-surface text-ink-primary hover:bg-surface-muted"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Retry Sync</span>
                </Button>
                {activitiesState.isOnline && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={activitiesState.clearSyncError}
                    className="text-danger hover:bg-danger-soft"
                  >
                    Dismiss
                  </Button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Existing LocalStorage Migration Banner */}
        {isCloudMode && localData.hasData && !migrationBannerDismissed && (
          <div
            data-testid="migration-banner"
            className="w-full border-b border-border-today bg-accent-soft px-3 py-2.5 sm:px-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-accent-text">
                <CloudUpload className="h-4 w-4 shrink-0" />
                <span>
                  Found <strong>{localData.totalCount}</strong> local{' '}
                  {localData.totalCount === 1 ? 'item' : 'items'} in this browser ready to
                  import into your cloud account.
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Button
                  variant="primary"
                  size="sm"
                  onClick={() => setMigrationModalOpen(true)}
                >
                  Import Local Data
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setMigrationBannerDismissed(true)}
                  className="text-accent-text"
                >
                  Later
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Unfinished Flexible Task Review Banner */}
        {pendingCount > 0 && (
          <div
            data-testid="rollover-banner"
            className="w-full border-b border-warning-border bg-warning-soft px-3 py-2.5 sm:px-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-warning">
                <RotateCcw className="h-4 w-4 shrink-0" />
                <span>
                  You have <strong>{pendingCount}</strong> unfinished flexible{' '}
                  {pendingCount === 1 ? 'task' : 'tasks'} from previous days ready for
                  manual review.
                </span>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setRolloverModalOpen(true)}
                className="border-warning-border bg-surface text-ink-primary hover:bg-surface-muted shrink-0"
              >
                Review Unfinished
              </Button>
            </div>
          </div>
        )}

        <main className="flex flex-1 flex-col w-full min-w-0">
          {activitiesState.isLoading ? (
            <div className="flex flex-1 items-center justify-center p-10 text-ink-secondary">
              <div className="flex items-center gap-2.5 text-sm font-medium">
                <Loader2 className="h-4 w-4 animate-spin text-accent" />
                <span>Syncing your calendar...</span>
              </div>
            </div>
          ) : (
            <CalendarGrid
              visibleDates={calendar.visibleDates}
              today={calendar.today}
              startDate={calendar.startDate}
              dayRange={calendar.dayRange}
              activities={activitiesState.activities}
              dailyNotes={activitiesState.dailyNotes}
              onSelectActivity={handleOpenEditModal}
              onToggleComplete={activitiesState.toggleActivityComplete}
              onMoveFlexibleTask={activitiesState.moveFlexibleTask}
              onAddForDate={(iso) => handleOpenCreateModal(iso)}
              onOpenDailyNote={(iso) => setDailyNoteDate(iso)}
            />
          )}
        </main>
      </div>

      {/* Modals & Mobile Sheet */}
      <MobileCalendarSheet
        open={mobileCalendarOpen}
        onClose={() => setMobileCalendarOpen(false)}
        calendar={calendar}
      />

      <ActivityModal
        open={activityModalOpen}
        defaultDate={activityModalDate}
        editingActivity={editingActivity}
        onCreate={activitiesState.createActivity}
        onUpdate={activitiesState.updateActivity}
        onDelete={activitiesState.deleteActivity}
        onClose={() => setActivityModalOpen(false)}
      />

      <RolloverReviewModal
        open={rolloverModalOpen}
        todayIso={todayIso}
        tasks={activitiesState.pendingRolloverTasks}
        onResolve={activitiesState.resolveRolloverTask}
        onClose={() => setRolloverModalOpen(false)}
      />

      <DailyNoteModal
        date={dailyNoteDate}
        initialContent={
          dailyNoteDate ? (activitiesState.dailyNotes[dailyNoteDate]?.content ?? '') : ''
        }
        onSave={activitiesState.saveDailyNote}
        onClose={() => setDailyNoteDate(null)}
      />

      <MigrationModal
        open={migrationModalOpen}
        summary={localData}
        onConfirmMigrate={handleConfirmMigration}
        onClose={() => setMigrationModalOpen(false)}
      />
    </div>
  );
}

export function App() {
  const [theme, setTheme] = useState<ThemeMode>('light');
  const auth = useAuth();

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));

  // Loading state while checking active Supabase session
  if (auth.isAuthEnabled && auth.isLoading) {
    return (
      <div className="flex min-h-screen w-full flex-col items-center justify-center bg-canvas text-ink-primary gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-[var(--df-radius-md)] bg-accent text-ink-inverse shadow-[var(--df-shadow-sm)]">
          <CalendarDays className="h-5 w-5" />
        </div>
        <div className="flex items-center gap-2 text-sm font-medium text-ink-secondary">
          <Loader2 className="h-4 w-4 animate-spin text-accent" />
          <span>Loading DailyFlow...</span>
        </div>
      </div>
    );
  }

  // Protected application gate: require sign-in when Supabase is configured
  if (auth.isAuthEnabled && !auth.user) {
    return <AuthScreen auth={auth} theme={theme} onToggleTheme={toggleTheme} />;
  }

  const isCloudMode = Boolean(auth.isAuthEnabled && auth.user);

  return (
    <CalendarWorkspace
      key={auth.user?.id ?? 'local'}
      userId={auth.user?.id ?? null}
      userEmail={auth.user?.email ?? null}
      isCloudMode={isCloudMode}
      theme={theme}
      onToggleTheme={toggleTheme}
      onSignOut={isCloudMode ? () => void auth.signOut() : undefined}
    />
  );
}
