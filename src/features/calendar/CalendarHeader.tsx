import { Link } from 'react-router-dom';
import { format, isSameDay } from 'date-fns';
import {
  Calendar as CalendarIcon,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  LogOut,
  Moon,
  Plus,
  RotateCcw,
  Settings,
  Sun,
} from 'lucide-react';
import { Button, SegmentedControl } from '@/components/ui';
import { cn } from '@/lib/cn';
import type { ISODateString } from '@/types/activity';
import type { DayRange, ThemeMode } from '@/types/calendar';
import { toISODate } from './dateUtils';
import type { CalendarNavigationState } from './useCalendarState';

const DAY_RANGE_OPTIONS = [
  { value: 3 as const, label: '3 Days' },
  { value: 5 as const, label: '5 Days' },
  { value: 7 as const, label: '7 Days' },
];

export interface CalendarHeaderProps {
  calendar: CalendarNavigationState;
  theme: ThemeMode;
  pendingRolloverCount: number;
  scheduledDates?: ReadonlySet<ISODateString>;
  onGoToToday: () => void;
  onToggleTheme: () => void;
  onAddActivity: () => void;
  onOpenRolloverReview: () => void;
  onOpenMobileCalendar: () => void;
  onSelectMobileDayCard: (isoDate: string) => void;
  activeMobileIso?: string;
  onSignOut?: () => void;
}

export function CalendarHeader({
  calendar,
  theme,
  pendingRolloverCount,
  scheduledDates,
  onGoToToday,
  onToggleTheme,
  onAddActivity,
  onOpenRolloverReview,
  onOpenMobileCalendar,
  onSelectMobileDayCard,
  activeMobileIso,
  onSignOut,
}: CalendarHeaderProps) {
  const windowLabel = `${calendar.dayRange} days`;
  const todayIso = toISODate(calendar.today);
  const isMobileAtToday =
    calendar.isStartToday && (!activeMobileIso || activeMobileIso === todayIso);

  return (
    <header
      data-calendar-header="true"
      className="sticky top-0 z-20 w-full border-b border-border-subtle bg-surface/95 backdrop-blur-md shadow-[var(--df-shadow-xs)]"
    >
      {/* Desktop Header */}
      <div className="hidden lg:flex w-full items-center justify-between gap-3 px-5 py-3.5 xl:px-6">
        <div className="flex items-baseline gap-3 min-w-0">
          <h2 className="text-xl font-semibold tracking-tight text-ink-primary truncate">
            {calendar.headerMonthYear}
          </h2>
          <span className="rounded-full border border-border-subtle bg-surface-muted px-2.5 py-0.5 text-xs font-medium text-ink-secondary tabular-nums whitespace-nowrap">
            {calendar.rangeSubtitle}
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {/* Four-Button Navigation + Today */}
          <div className="flex items-center gap-1" role="group" aria-label="Date navigation">
            <Button
              variant="secondary"
              size="icon"
              onClick={calendar.goToPreviousRange}
              aria-label={`Jump backward ${windowLabel}`}
              title={`Jump backward ${windowLabel} (Shift + ←)`}
            >
              <ChevronsLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="secondary"
              size="icon"
              onClick={calendar.goToPreviousDay}
              aria-label="Previous day"
              title="Previous day (←)"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant={calendar.isStartToday ? 'secondary' : 'primary'}
              size="sm"
              onClick={onGoToToday}
              aria-label="Go to today"
              title="Return to today"
            >
              Today
            </Button>
            <Button
              variant="secondary"
              size="icon"
              onClick={calendar.goToNextDay}
              aria-label="Next day"
              title="Next day (→)"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button
              variant="secondary"
              size="icon"
              onClick={calendar.goToNextRange}
              aria-label={`Jump forward ${windowLabel}`}
              title={`Jump forward ${windowLabel} (Shift + →)`}
            >
              <ChevronsRight className="h-4 w-4" />
            </Button>
          </div>

          <div className="h-5 w-px bg-border-subtle" aria-hidden="true" />

          {/* 3 / 5 / 7 Day Selector */}
          <SegmentedControl<DayRange>
            options={DAY_RANGE_OPTIONS}
            value={calendar.dayRange}
            onChange={calendar.setDayRange}
            ariaLabel="Number of visible days"
          />

          <div className="h-5 w-px bg-border-subtle" aria-hidden="true" />

          {/* Rollover Review Trigger (when pending tasks exist) */}
          {pendingRolloverCount > 0 && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onOpenRolloverReview}
              className="border-warning-border bg-warning-soft text-warning hover:bg-warning-soft"
              title="Review unfinished flexible tasks from previous days"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Review ({pendingRolloverCount})</span>
            </Button>
          )}

          {/* Universal Add Activity */}
          <Button variant="primary" size="sm" onClick={onAddActivity}>
            <Plus className="h-4 w-4" />
            <span>Add Activity</span>
          </Button>

          {/* Theme Switcher */}
          <Button
            variant="secondary"
            size="icon"
            onClick={onToggleTheme}
            aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
          >
            {theme === 'light' ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Sun className="h-4 w-4" />
            )}
          </Button>
        </div>
      </div>

      {/* Mobile & Tablet Header (< lg) */}
      <div className="flex flex-col gap-2.5 px-3 py-3 sm:px-4 lg:hidden w-full">
        {/* Row 1: Brand + Month/Year + Add + Month Sheet + Theme */}
        <div className="flex items-center justify-between gap-2 w-full">
          <div className="flex items-center gap-2 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--df-radius-sm)] bg-accent text-ink-inverse shadow-[var(--df-shadow-xs)]">
              <CalendarDays className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold tracking-tight text-ink-primary truncate leading-tight">
                {calendar.headerMonthYear}
              </h2>
              <p className="text-[11px] text-ink-secondary tabular-nums truncate">
                {calendar.rangeSubtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <Button variant="primary" size="sm" onClick={onAddActivity}>
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </Button>
            <Button
              variant="secondary"
              size="icon"
              onClick={onOpenMobileCalendar}
              aria-label="Open monthly calendar"
              title="Open monthly calendar"
            >
              <CalendarIcon className="h-4 w-4" />
            </Button>
            <Link
              to="/app/settings"
              aria-label="Settings and categories"
              title="Settings & Categories"
              className="inline-flex h-8 w-8 items-center justify-center rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface text-ink-primary shadow-[var(--df-shadow-xs)] hover:bg-surface-muted transition-colors"
            >
              <Settings className="h-4 w-4" />
            </Link>
            <Button
              variant="secondary"
              size="icon"
              onClick={onToggleTheme}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            >
              {theme === 'light' ? (
                <Moon className="h-4 w-4" />
              ) : (
                <Sun className="h-4 w-4" />
              )}
            </Button>
            {onSignOut && (
              <Button
                variant="secondary"
                size="icon"
                onClick={onSignOut}
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>

        {/* Row 2: 4-Button Navigation + 3/5/7 Selector */}
        <div className="flex flex-wrap items-center justify-between gap-2 w-full">
          <div className="flex items-center gap-1" role="group" aria-label="Date navigation">
            <Button
              variant="secondary"
              size="icon"
              onClick={calendar.goToPreviousRange}
              aria-label={`Jump backward ${windowLabel}`}
              title={`Jump backward ${windowLabel}`}
              className="h-8 w-7"
            >
              <ChevronsLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="secondary"
              size="icon"
              onClick={calendar.goToPreviousDay}
              aria-label="Previous day"
              title="Previous day"
              className="h-8 w-7"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant={isMobileAtToday ? 'secondary' : 'primary'}
              size="sm"
              data-testid="mobile-today-button"
              onClick={onGoToToday}
              aria-label="Go to today"
              className="px-2.5"
            >
              Today
            </Button>
            <Button
              variant="secondary"
              size="icon"
              onClick={calendar.goToNextDay}
              aria-label="Next day"
              title="Next day"
              className="h-8 w-7"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
            <Button
              variant="secondary"
              size="icon"
              onClick={calendar.goToNextRange}
              aria-label={`Jump forward ${windowLabel}`}
              title={`Jump forward ${windowLabel}`}
              className="h-8 w-7"
            >
              <ChevronsRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          <SegmentedControl<DayRange>
            options={DAY_RANGE_OPTIONS}
            value={calendar.dayRange}
            onChange={calendar.setDayRange}
            ariaLabel="Number of visible days"
            className="shrink-0"
          />
        </div>

        {/* Row 3: Compact Date Selector Strip for Active Window */}
        <div
          className={cn(
            'grid gap-1.5 w-full',
            calendar.dayRange === 3 && 'grid-cols-3',
            calendar.dayRange === 5 && 'grid-cols-5',
            calendar.dayRange === 7 && 'grid-cols-7',
          )}
          aria-label="Active dates quick jump"
        >
          {calendar.visibleDates.map((date) => {
            const iso = toISODate(date);
            const isTodayDate = isSameDay(date, calendar.today);
            const isActive = activeMobileIso
              ? activeMobileIso === iso
              : isSameDay(date, calendar.startDate);
            const hasScheduledEvent = Boolean(scheduledDates?.has(iso));

            return (
              <button
                key={iso}
                type="button"
                data-strip-date={iso}
                data-active={isActive ? 'true' : 'false'}
                data-today={isTodayDate ? 'true' : 'false'}
                data-has-scheduled={hasScheduledEvent ? 'true' : 'false'}
                aria-pressed={isActive}
                aria-current={isTodayDate ? 'date' : undefined}
                aria-label={
                  hasScheduledEvent
                    ? `${format(date, 'EEEE, MMMM d')} — has scheduled events`
                    : format(date, 'EEEE, MMMM d')
                }
                onClick={() => onSelectMobileDayCard(iso)}
                className={cn(
                  'flex flex-col items-center justify-center rounded-[var(--df-radius-sm)] border py-1.5 px-1 transition-all duration-150 cursor-pointer min-w-0',
                  isActive
                    ? 'border-accent bg-accent text-ink-inverse shadow-[var(--df-shadow-xs)]'
                    : isTodayDate
                      ? 'border-border-today bg-today text-accent-text ring-1 ring-inset ring-accent/35 shadow-[var(--df-shadow-xs)]'
                      : 'border-border-subtle bg-surface-muted text-ink-secondary hover:bg-subtle',
                )}
              >
                <span className="text-[10px] font-semibold uppercase tracking-wide leading-none truncate">
                  {format(date, calendar.dayRange === 7 ? 'EEEEE' : 'EEE')}
                </span>
                <span className="mt-1 text-xs font-semibold tabular-nums leading-none">
                  {format(date, 'd')}
                </span>
                <span className="mt-1 flex h-1.5 items-center justify-center">
                  {hasScheduledEvent && (
                    <span
                      data-testid="scheduled-event-dot"
                      aria-hidden="true"
                      className={cn(
                        'h-1.5 w-1.5 rounded-full',
                        isActive ? 'bg-amber-300' : 'bg-warning',
                      )}
                    />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </header>
  );
}
