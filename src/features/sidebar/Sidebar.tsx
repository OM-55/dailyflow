import { Link } from 'react-router-dom';
import {
  CalendarDays,
  Cloud,
  CloudOff,
  Download,
  Keyboard,
  LogOut,
  Monitor,
  Moon,
  Settings,
  Sun,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import type { CalendarNavigationState } from '@/features/calendar/useCalendarState';
import type { ISODateString } from '@/types/activity';
import type { Category } from '@/types/category';
import type { ThemePreference } from '@/types/calendar';
import { MiniCalendar } from './MiniCalendar';

export interface SidebarProps {
  calendar: CalendarNavigationState;
  categories: readonly Category[];
  scheduledDates?: ReadonlySet<ISODateString>;
  userEmail?: string | null;
  isCloudMode?: boolean;
  isOnline?: boolean;
  themePreference?: ThemePreference;
  onSetThemePreference?: (pref: ThemePreference) => void;
  canInstallPwa?: boolean;
  onInstallPwa?: () => void;
  onSignOut?: () => void;
}

export function Sidebar({
  calendar,
  categories,
  scheduledDates,
  userEmail,
  isCloudMode = false,
  isOnline = true,
  themePreference = 'light',
  onSetThemePreference,
  canInstallPwa = false,
  onInstallPwa,
  onSignOut,
}: SidebarProps) {
  return (
    <aside
      aria-label="Calendar sidebar"
      className="hidden lg:flex lg:flex-col w-[272px] xl:w-[296px] shrink-0 bg-sidebar border-r border-border-subtle shadow-[var(--df-shadow-xs)]"
    >
      <div className="sticky top-0 flex h-screen flex-col justify-between overflow-y-auto px-4 py-5">
        <div className="space-y-4">
          {/* Brand Header */}
          <Link
            to="/"
            title="Visit DailyFlow homepage"
            className="flex items-center gap-3 px-1 group"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--df-radius-sm)] bg-accent text-ink-inverse shadow-[var(--df-shadow-sm)] group-hover:bg-accent-hover transition-colors">
              <CalendarDays className="h-4.5 w-4.5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-semibold tracking-tight text-ink-primary leading-tight">
                DailyFlow
              </h1>
              <p className="text-xs text-ink-muted truncate">
                Flexible daily planner
              </p>
            </div>
          </Link>

          {/* Mini Monthly Calendar Card */}
          <Card elevated className="p-3.5">
            <MiniCalendar
              month={calendar.miniCalendarMonth}
              today={calendar.today}
              selectedStartDate={calendar.startDate}
              rangeEndDate={calendar.endDate}
              scheduledDates={scheduledDates}
              onSelectDate={calendar.selectDate}
              onPreviousMonth={calendar.goToPreviousMonth}
              onNextMonth={calendar.goToNextMonth}
            />
          </Card>

          {/* Active Window & Keyboard Shortcuts Hint */}
          <Card muted className="p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Active Window
              </span>
              <Badge tone="accent">{calendar.dayRange} Days</Badge>
            </div>
            <p className="text-sm font-medium text-ink-primary tabular-nums">
              {calendar.rangeSubtitle}
            </p>
            <div className="border-t border-border-subtle pt-2 space-y-1 text-[11px] text-ink-muted">
              <div className="flex items-center gap-1.5 font-medium text-ink-secondary">
                <Keyboard className="h-3 w-3 shrink-0" />
                <span>Keyboard shortcuts</span>
              </div>
              <p className="flex items-center justify-between">
                <span>Move 1 day</span>
                <span className="font-mono text-[10px] text-ink-primary">← / →</span>
              </p>
              <p className="flex items-center justify-between">
                <span>Jump {calendar.dayRange} days</span>
                <span className="font-mono text-[10px] text-ink-primary">Shift + ← / →</span>
              </p>
            </div>
          </Card>

          {/* Dynamic Category Color Legend + Manage Link */}
          <div className="space-y-2 px-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Categories
              </h3>
              <Link
                to="/app/settings"
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-accent-text hover:bg-accent-soft transition-colors"
                title="Manage categories and settings"
              >
                <Settings className="h-3 w-3" />
                <span>Manage</span>
              </Link>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((cat) => (
                <Badge key={cat.id} categoryColor={cat.colorToken} showDot>
                  {cat.label}
                </Badge>
              ))}
            </div>
          </div>
        </div>

        {/* Account, Theme & Install Footer */}
        <div className="mt-5 border-t border-border-subtle pt-3.5 px-1 space-y-3">
          {canInstallPwa && onInstallPwa && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onInstallPwa}
              className="w-full justify-center"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Install DailyFlow App</span>
            </Button>
          )}

          {onSetThemePreference && (
            <div
              className="grid grid-cols-3 gap-0.5 rounded-[var(--df-radius-sm)] border border-border-subtle bg-subtle p-0.5"
              role="group"
              aria-label="Theme preference"
            >
              {(
                [
                  { id: 'light', label: 'Light', icon: Sun },
                  { id: 'dark', label: 'Dark', icon: Moon },
                  { id: 'system', label: 'Auto', icon: Monitor },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = themePreference === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSetThemePreference(id)}
                    aria-pressed={active}
                    className={
                      active
                        ? 'inline-flex items-center justify-center gap-1 rounded-[6px] bg-surface py-1 text-[11px] font-semibold text-accent-text shadow-[var(--df-shadow-xs)] cursor-pointer'
                        : 'inline-flex items-center justify-center gap-1 rounded-[6px] py-1 text-[11px] font-medium text-ink-secondary hover:text-ink-primary cursor-pointer'
                    }
                  >
                    <Icon className="h-3 w-3" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          )}

          {isCloudMode && userEmail ? (
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary">
                  {isOnline ? (
                    <>
                      <Cloud className="h-3.5 w-3.5 shrink-0 text-accent" />
                      <span>Cloud synced</span>
                    </>
                  ) : (
                    <>
                      <CloudOff className="h-3.5 w-3.5 shrink-0 text-warning" />
                      <span className="text-warning">Offline</span>
                    </>
                  )}
                </div>
                <p
                  className="mt-0.5 text-xs font-medium text-ink-primary truncate"
                  title={userEmail}
                >
                  {userEmail}
                </p>
              </div>
              {onSignOut && (
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={onSignOut}
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut className="h-4 w-4" />
                </Button>
              )}
            </div>
          ) : (
            <p className="text-[11px] text-ink-muted leading-relaxed">
              Local storage mode · Scheduled events stay anchored while flexible tasks remain fluid.
            </p>
          )}
        </div>
      </div>
    </aside>
  );
}
