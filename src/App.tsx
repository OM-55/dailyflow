import { useCallback, useMemo, useState } from 'react';
import { startOfDay } from 'date-fns';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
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
import { ForgotPasswordPage } from '@/features/auth/ForgotPasswordPage';
import { LoginPage } from '@/features/auth/LoginPage';
import { SignupPage } from '@/features/auth/SignupPage';
import { useAuth } from '@/features/auth/useAuth';
import { CalendarGrid } from '@/features/calendar/CalendarGrid';
import { CalendarHeader } from '@/features/calendar/CalendarHeader';
import { toISODate } from '@/features/calendar/dateUtils';
import { useCalendarKeyboardNav } from '@/features/calendar/useCalendarKeyboardNav';
import { useCalendarState } from '@/features/calendar/useCalendarState';
import { useMobileActiveDay } from '@/features/calendar/useMobileActiveDay';
import { SettingsPage } from '@/features/categories/SettingsPage';
import { useCategories, type CategoriesState } from '@/features/categories/useCategories';
import { HomePage } from '@/features/marketing/HomePage';
import { MigrationModal } from '@/features/migration/MigrationModal';
import {
  inspectLocalData,
  migrateLocalDataToCloud,
  type LocalDataSummary,
} from '@/features/migration/localMigrationService';
import { PwaPrompts } from '@/features/pwa/PwaPrompts';
import { usePwa } from '@/features/pwa/usePwa';
import { MobileCalendarSheet } from '@/features/sidebar/MobileCalendarSheet';
import { Sidebar } from '@/features/sidebar/Sidebar';
import { useTheme } from '@/features/theme/useTheme';
import { supabase } from '@/lib/supabaseClient';
import { createActivityRepository, createCategoryRepository } from '@/services';
import type { Activity, ISODateString } from '@/types/activity';
import type { ThemeMode, ThemePreference } from '@/types/calendar';

interface WorkspaceProps {
  userId: string | null;
  userEmail: string | null;
  isCloudMode: boolean;
  categoriesState: CategoriesState;
  theme: ThemeMode;
  themePreference: ThemePreference;
  onToggleTheme: () => void;
  onSetThemePreference: (pref: ThemePreference) => void;
  canInstallPwa: boolean;
  onInstallPwa: () => void;
  onSignOut?: () => void;
}

function CalendarWorkspace({
  userId,
  userEmail,
  isCloudMode,
  categoriesState,
  theme,
  themePreference,
  onToggleTheme,
  onSetThemePreference,
  canInstallPwa,
  onInstallPwa,
  onSignOut,
}: WorkspaceProps) {
  const [mobileCalendarOpen, setMobileCalendarOpen] = useState(false);
  const [isDragActive, setIsDragActive] = useState(false);

  const calendar = useCalendarState(5);
  const todayIso = toISODate(calendar.today);
  const windowStartIso = toISODate(calendar.startDate);
  const windowEndIso = toISODate(calendar.endDate);
  const visibleIsos = useMemo(
    () => calendar.visibleDates.map((d) => toISODate(d)),
    [calendar.visibleDates],
  );

  const repository = useMemo(() => createActivityRepository(userId), [userId]);
  const activitiesState = useActivities(
    todayIso,
    windowStartIso,
    windowEndIso,
    repository,
  );

  // Dates that contain at least one Scheduled Event (flexible tasks intentionally excluded)
  const scheduledDates = useMemo(() => {
    const dates = new Set<ISODateString>();
    for (const activity of activitiesState.activities) {
      if (activity.kind === 'scheduled') {
        dates.add(activity.date);
      }
    }
    return dates;
  }, [activitiesState.activities]);

  const { activeMobileIso, scrollToDay } = useMobileActiveDay({
    visibleIsos,
    disabled: activitiesState.isLoading,
  });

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
    isCloudMode
      ? inspectLocalData()
      : {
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

  // Desktop keyboard navigation (disabled while any modal or DnD drag is active)
  const anyOverlayOpen =
    activityModalOpen ||
    rolloverModalOpen ||
    Boolean(dailyNoteDate) ||
    migrationModalOpen ||
    mobileCalendarOpen;

  useCalendarKeyboardNav({
    disabled: anyOverlayOpen || isDragActive,
    onPreviousDay: calendar.goToPreviousDay,
    onNextDay: calendar.goToNextDay,
    onPreviousRange: calendar.goToPreviousRange,
    onNextRange: calendar.goToNextRange,
  });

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

  const handleSelectMobileDayCard = useCallback(
    (isoDate: string) => {
      scrollToDay(isoDate, 'smooth');
    },
    [scrollToDay],
  );

  const handleGoToToday = useCallback(() => {
    const realTodayIso = toISODate(startOfDay(new Date()));
    calendar.goToToday();
    scrollToDay(realTodayIso, 'smooth');
  }, [calendar, scrollToDay]);

  const handleSelectDateFromSheet = useCallback(
    (date: Date) => {
      const targetIso = toISODate(date);
      calendar.selectDate(date);
      scrollToDay(targetIso, 'smooth');
    },
    [calendar, scrollToDay],
  );

  const handleConfirmMigration = async () => {
    if (!supabase || !userId) {
      throw new Error('Sign in to Supabase before migrating local data.');
    }
    const result = await migrateLocalDataToCloud(supabase, userId);
    setLocalData(inspectLocalData());
    await activitiesState.refresh();
    return result;
  };

  const editingSeries =
    editingActivity &&
    editingActivity.kind === 'flexible' &&
    editingActivity.recurrenceSeriesId
      ? (activitiesState.seriesById.get(editingActivity.recurrenceSeriesId) ?? null)
      : null;

  const pendingCount = activitiesState.pendingRolloverTasks.length;

  return (
    <div className="min-h-screen w-full flex flex-col lg:flex-row bg-canvas text-ink-primary overflow-x-clip transition-colors duration-200">
      {/* Desktop Left Sidebar */}
      <Sidebar
        calendar={calendar}
        categories={categoriesState.categories}
        scheduledDates={scheduledDates}
        userEmail={userEmail}
        isCloudMode={isCloudMode}
        isOnline={activitiesState.isOnline}
        themePreference={themePreference}
        onSetThemePreference={onSetThemePreference}
        canInstallPwa={canInstallPwa}
        onInstallPwa={onInstallPwa}
        onSignOut={onSignOut}
      />

      {/* Main Calendar Workspace */}
      <div className="flex min-h-screen flex-1 min-w-0 w-full flex-col">
        <CalendarHeader
          calendar={calendar}
          theme={theme}
          pendingRolloverCount={pendingCount}
          scheduledDates={scheduledDates}
          onGoToToday={handleGoToToday}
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
                  {!activitiesState.isOnline
                    ? 'You are offline — app shell loaded. Reconnect to sync changes with the cloud.'
                    : activitiesState.syncError}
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
              categories={categoriesState.categories}
              dailyNotes={activitiesState.dailyNotes}
              onSelectActivity={handleOpenEditModal}
              onToggleComplete={activitiesState.toggleActivityComplete}
              onMoveFlexibleTask={activitiesState.moveFlexibleTask}
              onAddForDate={(iso) => handleOpenCreateModal(iso)}
              onOpenDailyNote={(iso) => setDailyNoteDate(iso)}
              onDragActiveChange={setIsDragActive}
            />
          )}
        </main>
      </div>

      {/* Modals & Mobile Sheet */}
      <MobileCalendarSheet
        open={mobileCalendarOpen}
        onClose={() => setMobileCalendarOpen(false)}
        calendar={calendar}
        scheduledDates={scheduledDates}
        onGoToToday={handleGoToToday}
        onSelectDate={handleSelectDateFromSheet}
      />

      <ActivityModal
        open={activityModalOpen}
        defaultDate={activityModalDate}
        todayIso={todayIso}
        categories={categoriesState.categories}
        editingActivity={editingActivity}
        editingSeries={editingSeries}
        onCreate={activitiesState.createActivity}
        onUpdate={activitiesState.updateActivity}
        onDelete={activitiesState.deleteActivity}
        onUpdateSeries={activitiesState.updateRecurringSeries}
        onSkipOccurrence={activitiesState.skipRecurringOccurrence}
        onStopSeries={activitiesState.stopRecurringSeries}
        onDeleteSeries={activitiesState.deleteRecurringSeries}
        onClose={() => setActivityModalOpen(false)}
      />

      <RolloverReviewModal
        open={rolloverModalOpen}
        todayIso={todayIso}
        tasks={activitiesState.pendingRolloverTasks}
        categories={categoriesState.categories}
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

function FullScreenLoading() {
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

export function App() {
  const navigate = useNavigate();
  const auth = useAuth();
  const themeState = useTheme(auth.user?.id ?? null);
  const pwa = usePwa();

  const userId = auth.user?.id ?? null;
  const categoryRepository = useMemo(() => createCategoryRepository(userId), [userId]);
  const categoriesState = useCategories(categoryRepository);

  const handleSignOut = async () => {
    await auth.signOut();
    navigate('/login', { replace: true });
  };

  const isCloudMode = Boolean(auth.isAuthEnabled && auth.user);

  const renderProtectedApp = () => {
    if (auth.isAuthEnabled && auth.isLoading) {
      return <FullScreenLoading />;
    }
    if (auth.isAuthEnabled && !auth.user) {
      return <Navigate to="/login" replace />;
    }
    return (
      <CalendarWorkspace
        key={userId ?? 'local'}
        userId={userId}
        userEmail={auth.user?.email ?? null}
        isCloudMode={isCloudMode}
        categoriesState={categoriesState}
        theme={themeState.resolvedTheme}
        themePreference={themeState.preference}
        onToggleTheme={themeState.toggleTheme}
        onSetThemePreference={themeState.setPreference}
        canInstallPwa={pwa.canInstall}
        onInstallPwa={() => void pwa.promptInstall()}
        onSignOut={isCloudMode ? () => void handleSignOut() : undefined}
      />
    );
  };

  const renderProtectedSettings = () => {
    if (auth.isAuthEnabled && auth.isLoading) {
      return <FullScreenLoading />;
    }
    if (auth.isAuthEnabled && !auth.user) {
      return <Navigate to="/login" replace />;
    }
    return (
      <SettingsPage
        categoriesState={categoriesState}
        theme={themeState.resolvedTheme}
        themePreference={themeState.preference}
        onToggleTheme={themeState.toggleTheme}
        onSetThemePreference={themeState.setPreference}
      />
    );
  };

  return (
    <>
      <Routes>
        <Route
          path="/"
          element={
            <HomePage
              isAuthenticated={Boolean(auth.user)}
              theme={themeState.resolvedTheme}
              themePreference={themeState.preference}
              onToggleTheme={themeState.toggleTheme}
              onSetThemePreference={themeState.setPreference}
            />
          }
        />
        <Route
          path="/login"
          element={
            <LoginPage
              auth={auth}
              theme={themeState.resolvedTheme}
              onToggleTheme={themeState.toggleTheme}
            />
          }
        />
        <Route
          path="/signup"
          element={
            <SignupPage
              auth={auth}
              theme={themeState.resolvedTheme}
              onToggleTheme={themeState.toggleTheme}
            />
          }
        />
        <Route
          path="/forgot-password"
          element={
            <ForgotPasswordPage
              auth={auth}
              theme={themeState.resolvedTheme}
              onToggleTheme={themeState.toggleTheme}
            />
          }
        />
        <Route path="/app" element={renderProtectedApp()} />
        <Route path="/app/settings" element={renderProtectedSettings()} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <PwaPrompts pwa={pwa} />
    </>
  );
}
