import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  Cloud,
  GripVertical,
  Keyboard,
  Laptop,
  Monitor,
  Moon,
  RotateCcw,
  Smartphone,
  Sparkles,
  Sun,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import type { ThemeMode, ThemePreference } from '@/types/calendar';
import { CalendarHeroPreview } from './CalendarHeroPreview';

export interface HomePageProps {
  isAuthenticated: boolean;
  theme: ThemeMode;
  themePreference: ThemePreference;
  onToggleTheme: () => void;
  onSetThemePreference: (pref: ThemePreference) => void;
}

const FEATURES = [
  {
    icon: Sparkles,
    title: 'Flexible daily planning',
    description:
      'Organize activities by date without being forced to drag every single task into a rigid 24-hour hourly grid.',
  },
  {
    icon: CalendarClock,
    title: 'Scheduled events & untimed tasks',
    description:
      'Fixed-time commitments stay pinned at the top of each day, while flexible tasks sit cleanly below with optional effort estimates.',
  },
  {
    icon: RotateCcw,
    title: 'Manual task rollover',
    description:
      'Review unfinished flexible tasks from previous days on your own terms — move to tomorrow, pick a date, keep, or discard. Scheduled events never shift automatically.',
  },
  {
    icon: GripVertical,
    title: 'Drag and drop',
    description:
      'Reorder flexible tasks within a day or move them across day columns with tactile mouse, touch, and keyboard drag-and-drop.',
  },
  {
    icon: CalendarRange,
    title: 'Monthly & multi-day views',
    description:
      'Switch seamlessly between 3, 5, and 7-day boards paired with a monthly mini-calendar and fast desktop arrow-key navigation.',
  },
  {
    icon: Cloud,
    title: 'Cross-device cloud sync',
    description:
      'Backed by Supabase PostgreSQL, Row Level Security, and Realtime synchronization so changes appear live across signed-in devices.',
  },
  {
    icon: BarChart3,
    title: 'Focused productivity tracking',
    description:
      'Track daily flexible task completion separately from scheduled commitments, with per-day notes tucked neatly out of the way.',
  },
] as const;

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Anchor fixed commitments',
    description:
      'Add classes, meetings, or sessions with start and end times. Each stays one crisp card at the top of its day.',
  },
  {
    step: '02',
    title: 'Plan flexible work by day',
    description:
      'List tasks you want done on a date with optional durations, priorities, categories, and notes — zero artificial time slots.',
  },
  {
    step: '03',
    title: 'Adapt without guilt',
    description:
      'Drag tasks to another day anytime, or use the manual unfinished-task review each morning so nothing falls through the cracks.',
  },
] as const;

export function HomePage({
  isAuthenticated,
  theme,
  themePreference,
  onToggleTheme,
  onSetThemePreference,
}: HomePageProps) {
  const primaryHref = isAuthenticated ? '/app' : '/signup';

  return (
    <div className="min-h-screen w-full bg-canvas text-ink-primary transition-colors duration-200 overflow-x-clip">
      {/* Public Header */}
      <header className="sticky top-0 z-30 w-full border-b border-border-subtle bg-surface/92 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-ink-primary hover:opacity-90 transition-opacity"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-[var(--df-radius-sm)] bg-accent text-ink-inverse shadow-[var(--df-shadow-xs)]">
              <CalendarDays className="h-4 w-4" />
            </div>
            <span className="text-base font-semibold tracking-tight">DailyFlow</span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-ink-secondary"
          >
            <a href="#features" className="hover:text-ink-primary transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-ink-primary transition-colors">
              How it Works
            </a>
            <a href="#about" className="hover:text-ink-primary transition-colors">
              About
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Button
              variant="secondary"
              size="icon"
              onClick={onToggleTheme}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
              title={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </Button>

            {isAuthenticated ? (
              <Link
                to="/app"
                className="inline-flex h-9 items-center gap-1.5 rounded-[var(--df-radius-sm)] bg-accent px-3.5 text-sm font-medium text-ink-inverse shadow-[var(--df-shadow-xs)] hover:bg-accent-hover transition-colors"
              >
                <span>Open App</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex h-9 items-center rounded-[var(--df-radius-sm)] px-3 text-sm font-medium text-ink-secondary hover:bg-subtle hover:text-ink-primary transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/signup"
                  className="inline-flex h-9 items-center gap-1.5 rounded-[var(--df-radius-sm)] bg-accent px-3.5 text-sm font-medium text-ink-inverse shadow-[var(--df-shadow-xs)] hover:bg-accent-hover transition-colors"
                >
                  <span>Get Started</span>
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="w-full">
        {/* Hero Section */}
        <section className="mx-auto w-full max-w-6xl px-4 pt-12 pb-16 sm:px-6 sm:pt-16 lg:pt-20">
          <div className="mx-auto max-w-3xl text-center space-y-5">
            <Badge tone="accent" className="px-3 py-1">
              Flexible Daily Planning Calendar
            </Badge>

            <h1 className="text-4xl font-bold tracking-tight text-ink-primary sm:text-5xl lg:text-[54px] leading-[1.08]">
              Plan your days. Not every minute.
            </h1>

            <p className="mx-auto max-w-2xl text-base sm:text-lg text-ink-secondary leading-relaxed">
              DailyFlow is a flexible daily planning calendar that combines scheduled
              events, flexible tasks and intelligent task management.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                to={primaryHref}
                className="inline-flex h-11 items-center gap-2 rounded-[var(--df-radius-sm)] bg-accent px-5 text-sm font-semibold text-ink-inverse shadow-[var(--df-shadow-sm)] hover:bg-accent-hover transition-colors"
              >
                <span>{isAuthenticated ? 'Open Calendar' : 'Get Started'}</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <a
                href="#features"
                className="inline-flex h-11 items-center rounded-[var(--df-radius-sm)] border border-border-strong bg-surface px-5 text-sm font-semibold text-ink-primary shadow-[var(--df-shadow-xs)] hover:bg-surface-muted transition-colors"
              >
                Explore Features
              </a>
            </div>
          </div>

          {/* Interactive Calendar Product Preview */}
          <div className="mt-12 sm:mt-14">
            <CalendarHeroPreview />
            <p className="mt-3 text-center text-xs text-ink-muted">
              Interactive preview — try clicking a flexible task checkbox above.
            </p>
          </div>
        </section>

        {/* Features Section */}
        <section
          id="features"
          className="border-t border-border-subtle bg-surface/60 py-16 sm:py-20"
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl space-y-2.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-accent-text">
                Features
              </span>
              <h2 className="text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
                Built around how real days actually unfold
              </h2>
              <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
                Keep fixed commitments crystal clear while giving untimed tasks the
                breathing room they need.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <Card
                    key={feature.title}
                    elevated
                    className="p-5 flex flex-col gap-3 hover:border-border-strong transition-colors"
                  >
                    <div className="flex h-9 w-9 items-center justify-center rounded-[var(--df-radius-sm)] bg-accent-soft text-accent-text">
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <h3 className="text-sm font-semibold text-ink-primary">
                      {feature.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-ink-secondary leading-relaxed">
                      {feature.description}
                    </p>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>

        {/* How DailyFlow Works */}
        <section id="how-it-works" className="border-t border-border-subtle py-16 sm:py-20">
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <div className="max-w-2xl space-y-2.5">
              <span className="text-xs font-semibold uppercase tracking-wider text-accent-text">
                How DailyFlow Works
              </span>
              <h2 className="text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
                Three calm steps from overwhelm to a clear day
              </h2>
            </div>

            <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-3">
              {WORKFLOW_STEPS.map((item) => (
                <Card key={item.step} elevated className="p-6 space-y-3">
                  <span className="inline-flex rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-accent-text tabular-nums">
                    Step {item.step}
                  </span>
                  <h3 className="text-base font-semibold text-ink-primary">
                    {item.title}
                  </h3>
                  <p className="text-sm text-ink-secondary leading-relaxed">
                    {item.description}
                  </p>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Desktop & Mobile Compatibility / About */}
        <section
          id="about"
          className="border-t border-border-subtle bg-surface/60 py-16 sm:py-20"
        >
          <div className="mx-auto w-full max-w-6xl px-4 sm:px-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 items-stretch">
              <Card elevated className="p-6 space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-[var(--df-radius-sm)] bg-accent-soft text-accent-text">
                    <Laptop className="h-4.5 w-4.5" />
                  </div>
                  <h3 className="text-base font-semibold text-ink-primary">
                    Desktop-first precision
                  </h3>
                </div>
                <p className="text-sm text-ink-secondary leading-relaxed">
                  Full-width 3, 5, and 7-day columns paired with a monthly sidebar
                  calendar, smooth drag-and-drop, and desktop keyboard navigation
                  (<kbd className="rounded border border-border-strong bg-surface-muted px-1.5 py-0.5 text-xs font-semibold">←</kbd>{' '}
                  /{' '}
                  <kbd className="rounded border border-border-strong bg-surface-muted px-1.5 py-0.5 text-xs font-semibold">→</kbd>{' '}
                  by day,{' '}
                  <kbd className="rounded border border-border-strong bg-surface-muted px-1.5 py-0.5 text-xs font-semibold">Shift</kbd>{' '}
                  + arrows by full window).
                </p>
                <div className="flex items-center gap-2 text-xs text-ink-muted">
                  <Keyboard className="h-3.5 w-3.5" />
                  <span>Shortcuts stay out of the way while typing or dragging.</span>
                </div>
              </Card>

              <Card elevated className="p-6 space-y-4">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-[var(--df-radius-sm)] bg-accent-soft text-accent-text">
                    <Smartphone className="h-4.5 w-4.5" />
                  </div>
                  <h3 className="text-base font-semibold text-ink-primary">
                    Mobile-ready & installable PWA
                  </h3>
                </div>
                <p className="text-sm text-ink-secondary leading-relaxed">
                  On phones, DailyFlow switches to a clean full-width stacked daily view
                  with a quick-jump date bar, touch-friendly drag handles, and a monthly
                  sheet. Install it to your home screen or desktop as a standalone Progressive
                  Web App with offline app-shell loading.
                </p>
                <div className="flex items-center gap-2 text-xs text-ink-muted">
                  <Cloud className="h-3.5 w-3.5" />
                  <span>Cloud sync keeps every device updated when online.</span>
                </div>
              </Card>
            </div>
          </div>
        </section>

        {/* Final CTA */}
        <section className="border-t border-border-subtle py-16 sm:py-20">
          <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 text-center">
            <Card
              elevated
              className="p-8 sm:p-12 border-border-today bg-today/55 space-y-5 shadow-[var(--df-shadow-md)]"
            >
              <h2 className="text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
                Ready for a calmer way to plan your week?
              </h2>
              <p className="mx-auto max-w-xl text-sm sm:text-base text-ink-secondary">
                Create your free DailyFlow account and organize fixed events and flexible
                tasks in one place.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <Link
                  to={primaryHref}
                  className="inline-flex h-11 items-center gap-2 rounded-[var(--df-radius-sm)] bg-accent px-6 text-sm font-semibold text-ink-inverse shadow-[var(--df-shadow-sm)] hover:bg-accent-hover transition-colors"
                >
                  <span>{isAuthenticated ? 'Go to Your Calendar' : 'Get Started Free'}</span>
                  <ArrowRight className="h-4 w-4" />
                </Link>
                {!isAuthenticated && (
                  <Link
                    to="/login"
                    className="inline-flex h-11 items-center rounded-[var(--df-radius-sm)] border border-border-strong bg-surface px-5 text-sm font-semibold text-ink-primary hover:bg-surface-muted transition-colors"
                  >
                    Sign In
                  </Link>
                )}
              </div>
            </Card>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-border-subtle bg-surface py-8">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-[6px] bg-accent text-ink-inverse">
              <CalendarDays className="h-3.5 w-3.5" />
            </div>
            <span className="text-sm font-semibold text-ink-primary">DailyFlow</span>
            <span className="text-xs text-ink-muted">
              · Plan your days. Not every minute.
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-ink-secondary">
            <a href="#features" className="hover:text-ink-primary transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-ink-primary transition-colors">
              How it Works
            </a>
            <Link to="/login" className="hover:text-ink-primary transition-colors">
              Sign In
            </Link>
            <Link to="/signup" className="hover:text-ink-primary transition-colors">
              Sign Up
            </Link>

            <div
              className="inline-flex items-center rounded-[6px] border border-border-subtle bg-subtle p-0.5"
              role="group"
              aria-label="Theme preference"
            >
              {(
                [
                  { id: 'light', label: 'Light', icon: Sun },
                  { id: 'dark', label: 'Dark', icon: Moon },
                  { id: 'system', label: 'System', icon: Monitor },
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
                        ? 'inline-flex items-center gap-1 rounded-[4px] bg-surface px-2 py-1 text-[11px] font-semibold text-accent-text shadow-[var(--df-shadow-xs)] cursor-pointer'
                        : 'inline-flex items-center gap-1 rounded-[4px] px-2 py-1 text-[11px] font-medium text-ink-secondary hover:text-ink-primary cursor-pointer'
                    }
                  >
                    <Icon className="h-3 w-3" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
