import { useState } from 'react';
import { addDays, format, startOfDay } from 'date-fns';
import {
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  CornerDownRight,
  GripVertical,
} from 'lucide-react';
import { Badge, Card } from '@/components/ui';
import { CATEGORIES } from '@/lib/categories';
import { cn } from '@/lib/cn';

/**
 * Interactive visual preview of the actual DailyFlow multi-day calendar
 * rendered with real semantic design tokens (responds to Light & Dark modes).
 */
export function CalendarHeroPreview() {
  const [checkedIds, setCheckedIds] = useState<Record<string, boolean>>({
    groceries: true,
  });

  const today = startOfDay(new Date());
  const days = [today, addDays(today, 1), addDays(today, 2)];

  const toggle = (id: string) =>
    setCheckedIds((prev) => ({ ...prev, [id]: !prev[id] }));

  return (
    <Card
      elevated
      className="w-full overflow-hidden border-border-strong/80 bg-canvas shadow-[var(--df-shadow-md)]"
    >
      {/* Window Chrome */}
      <div className="flex items-center justify-between gap-3 border-b border-border-subtle bg-surface px-4 py-2.5">
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="h-2.5 w-2.5 rounded-full bg-border-strong" />
          <span className="h-2.5 w-2.5 rounded-full bg-border-strong" />
          <span className="h-2.5 w-2.5 rounded-full bg-border-strong" />
        </div>
        <span className="text-xs font-medium text-ink-secondary tabular-nums">
          {format(today, 'MMMM yyyy')} · Multi-Day Board
        </span>
        <div className="hidden sm:inline-flex items-center rounded-[6px] border border-border-subtle bg-subtle p-0.5 text-[11px] font-medium">
          <span className="px-2 py-0.5 text-ink-muted">3D</span>
          <span className="rounded-[4px] bg-surface px-2 py-0.5 font-semibold text-accent-text shadow-[var(--df-shadow-xs)]">
            5D
          </span>
          <span className="px-2 py-0.5 text-ink-muted">7D</span>
        </div>
      </div>

      {/* Preview Body: Mini Sidebar + 3 Sample Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* Compact Mini Sidebar Preview (Desktop) */}
        <div className="hidden lg:flex lg:col-span-3 flex-col gap-3 border-r border-border-subtle bg-sidebar p-3.5">
          <div className="rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface p-3 shadow-[var(--df-shadow-xs)]">
            <p className="mb-2 text-xs font-semibold text-ink-primary">
              {format(today, 'MMMM yyyy')}
            </p>
            <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-medium text-ink-muted">
              {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
                <span key={i}>{d}</span>
              ))}
            </div>
            <div className="mt-1.5 grid grid-cols-7 gap-1 text-center text-[10px] tabular-nums">
              {Array.from({ length: 14 }, (_, idx) => {
                const dayNum = idx + 1;
                const isActive = idx === 5;
                const inWin = idx >= 5 && idx <= 9;
                return (
                  <span
                    key={dayNum}
                    className={cn(
                      'flex h-5 items-center justify-center rounded',
                      isActive
                        ? 'bg-accent font-semibold text-ink-inverse'
                        : inWin
                          ? 'bg-accent-soft text-accent-text font-medium'
                          : 'text-ink-secondary',
                    )}
                  >
                    {dayNum}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5 px-0.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              Categories
            </span>
            <div className="flex flex-wrap gap-1">
              <Badge category="study" showDot className="text-[10px] px-2 py-0.5">
                Study
              </Badge>
              <Badge category="work" showDot className="text-[10px] px-2 py-0.5">
                Work
              </Badge>
              <Badge category="health" showDot className="text-[10px] px-2 py-0.5">
                Health
              </Badge>
              <Badge category="errands" showDot className="text-[10px] px-2 py-0.5">
                Errands
              </Badge>
            </div>
          </div>
        </div>

        {/* Multi-Day Columns */}
        <div className="grid grid-cols-1 gap-3 p-3.5 sm:grid-cols-3 lg:col-span-9">
          {/* Day 1: Today */}
          <div className="flex flex-col overflow-hidden rounded-[var(--df-radius-md)] border border-border-today bg-today-body shadow-[var(--df-shadow-sm)]">
            <div className="h-1 w-full bg-accent" />
            <div className="flex items-center justify-between border-b border-border-today/70 bg-today px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-xs font-semibold text-ink-inverse tabular-nums">
                  {format(days[0], 'd')}
                </span>
                <div>
                  <p className="text-xs font-semibold text-accent-text leading-tight">
                    {format(days[0], 'EEEE')}
                  </p>
                  <p className="text-[10px] text-ink-muted">{format(days[0], 'MMM d')}</p>
                </div>
              </div>
              <Badge tone="accent" className="text-[10px] px-1.5 py-0">
                Today
              </Badge>
            </div>

            <div className="space-y-3 p-3 text-left">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  <CalendarClock className="h-3 w-3" />
                  Scheduled
                </span>
                <div
                  className="relative overflow-hidden rounded-[var(--df-radius-sm)] border px-2.5 py-2"
                  style={{
                    backgroundColor: CATEGORIES.study.bgVar,
                    borderColor: CATEGORIES.study.borderVar,
                  }}
                >
                  <span
                    className="absolute inset-y-0 left-0 w-1"
                    style={{ backgroundColor: CATEGORIES.study.dotVar }}
                  />
                  <div className="pl-1.5">
                    <p
                      className="text-[10px] font-semibold tabular-nums"
                      style={{ color: CATEGORIES.study.textVar }}
                    >
                      09:00 – 17:00
                    </p>
                    <p className="text-xs font-semibold text-ink-primary">College</p>
                  </div>
                </div>
              </div>

              <div className="border-t border-border-subtle/80" />

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                    <CheckCircle2 className="h-3 w-3" />
                    Flexible
                  </span>
                  <span className="rounded-full bg-subtle px-1.5 py-0.5 text-[10px] font-semibold text-ink-secondary tabular-nums">
                    {Number(Boolean(checkedIds.python)) +
                      Number(Boolean(checkedIds.groceries))}
                    /2
                  </span>
                </div>

                {[
                  {
                    id: 'python',
                    title: 'Study Python',
                    cat: CATEGORIES.study,
                    duration: '1h',
                    high: true,
                  },
                  {
                    id: 'groceries',
                    title: 'Pick up groceries',
                    cat: CATEGORIES.errands,
                  },
                ].map((item) => {
                  const done = Boolean(checkedIds[item.id]);
                  return (
                    <div
                      key={item.id}
                      onClick={() => toggle(item.id)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggle(item.id);
                        }
                      }}
                      className={cn(
                        'flex items-start gap-2 rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface px-2.5 py-2 shadow-[var(--df-shadow-xs)] cursor-pointer transition-opacity',
                        done && 'opacity-65',
                      )}
                    >
                      <span
                        className={cn(
                          'mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[4px] border',
                          done
                            ? 'bg-accent border-accent text-ink-inverse'
                            : 'border-border-strong bg-surface',
                        )}
                      >
                        {done && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p
                          className={cn(
                            'text-xs font-medium text-ink-primary leading-snug',
                            done && 'line-through text-ink-muted',
                          )}
                        >
                          {item.title}
                        </p>
                        <div className="mt-1 flex items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 text-[10px] text-ink-secondary">
                            <span
                              className="h-1.5 w-1.5 rounded-full"
                              style={{ backgroundColor: item.cat.dotVar }}
                            />
                            {item.cat.label}
                          </span>
                          {item.duration && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-subtle px-1.5 py-0.5 text-[10px] text-ink-secondary tabular-nums">
                              <Clock className="h-2.5 w-2.5" />
                              {item.duration}
                            </span>
                          )}
                        </div>
                      </div>
                      <GripVertical className="mt-0.5 h-3.5 w-3.5 text-ink-muted/60 shrink-0" />
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Day 2: Tomorrow */}
          <div className="flex flex-col overflow-hidden rounded-[var(--df-radius-md)] border border-border-subtle bg-surface-muted shadow-[var(--df-shadow-xs)]">
            <div className="flex items-center gap-2 border-b border-border-subtle bg-surface px-3 py-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-subtle text-xs font-semibold text-ink-primary tabular-nums">
                {format(days[1], 'd')}
              </span>
              <div>
                <p className="text-xs font-semibold text-ink-primary leading-tight">
                  {format(days[1], 'EEEE')}
                </p>
                <p className="text-[10px] text-ink-muted">{format(days[1], 'MMM d')}</p>
              </div>
            </div>

            <div className="space-y-3 p-3 text-left">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  <CalendarClock className="h-3 w-3" />
                  Scheduled
                </span>
                <div
                  className="relative overflow-hidden rounded-[var(--df-radius-sm)] border px-2.5 py-2"
                  style={{
                    backgroundColor: CATEGORIES.work.bgVar,
                    borderColor: CATEGORIES.work.borderVar,
                  }}
                >
                  <span
                    className="absolute inset-y-0 left-0 w-1"
                    style={{ backgroundColor: CATEGORIES.work.dotVar }}
                  />
                  <div className="pl-1.5">
                    <p
                      className="text-[10px] font-semibold tabular-nums"
                      style={{ color: CATEGORIES.work.textVar }}
                    >
                      15:00 – 16:00
                    </p>
                    <p className="text-xs font-semibold text-ink-primary">Team Sync</p>
                  </div>
                </div>
              </div>

              <div className="border-t border-border-subtle/80" />

              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  <CheckCircle2 className="h-3 w-3" />
                  Flexible
                </span>
                <div className="rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface px-2.5 py-2 shadow-[var(--df-shadow-xs)]">
                  <p className="text-xs font-medium text-ink-primary">
                    Complete assignment
                  </p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[10px] text-ink-secondary">
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: CATEGORIES.study.dotVar }}
                      />
                      Study
                    </span>
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-subtle px-1.5 py-0.5 text-[10px] text-ink-secondary tabular-nums">
                      <Clock className="h-2.5 w-2.5" />
                      45m
                    </span>
                  </div>
                  <div className="mt-1.5 inline-flex items-center gap-1 rounded-full border border-warning-border bg-warning-soft px-1.5 py-0.5 text-[9px] font-medium text-warning">
                    <CornerDownRight className="h-2.5 w-2.5" />
                    <span>Moved manually</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Day 3 */}
          <div className="hidden sm:flex flex-col overflow-hidden rounded-[var(--df-radius-md)] border border-border-subtle bg-surface-muted shadow-[var(--df-shadow-xs)]">
            <div className="flex items-center gap-2 border-b border-border-subtle bg-surface px-3 py-2.5">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-subtle text-xs font-semibold text-ink-primary tabular-nums">
                {format(days[2], 'd')}
              </span>
              <div>
                <p className="text-xs font-semibold text-ink-primary leading-tight">
                  {format(days[2], 'EEEE')}
                </p>
                <p className="text-[10px] text-ink-muted">{format(days[2], 'MMM d')}</p>
              </div>
            </div>

            <div className="space-y-3 p-3 text-left">
              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  <CalendarClock className="h-3 w-3" />
                  Scheduled
                </span>
                <div
                  className="relative overflow-hidden rounded-[var(--df-radius-sm)] border px-2.5 py-2"
                  style={{
                    backgroundColor: CATEGORIES.health.bgVar,
                    borderColor: CATEGORIES.health.borderVar,
                  }}
                >
                  <span
                    className="absolute inset-y-0 left-0 w-1"
                    style={{ backgroundColor: CATEGORIES.health.dotVar }}
                  />
                  <div className="pl-1.5">
                    <p
                      className="text-[10px] font-semibold tabular-nums"
                      style={{ color: CATEGORIES.health.textVar }}
                    >
                      19:00 – 20:00
                    </p>
                    <p className="text-xs font-semibold text-ink-primary">Badminton</p>
                  </div>
                </div>
              </div>

              <div className="border-t border-border-subtle/80" />

              <div className="space-y-1.5">
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  <CheckCircle2 className="h-3 w-3" />
                  Flexible
                </span>
                <div className="rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface px-2.5 py-2 shadow-[var(--df-shadow-xs)]">
                  <p className="text-xs font-medium text-ink-primary">
                    Weekly meal prep
                  </p>
                  <div className="mt-1 flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-1 text-[10px] text-ink-secondary">
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: CATEGORIES.health.dotVar }}
                      />
                      Health
                    </span>
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-subtle px-1.5 py-0.5 text-[10px] text-ink-secondary tabular-nums">
                      <Clock className="h-2.5 w-2.5" />
                      1h 30m
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}
