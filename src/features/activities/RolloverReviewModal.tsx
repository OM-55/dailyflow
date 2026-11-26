import { useEffect, useState } from 'react';
import { format, parseISO } from 'date-fns';
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  Pin,
  Repeat,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { Badge, Button, Card } from '@/components/ui';
import { formatDuration, resolveCategoryDisplay } from '@/lib/categories';
import { PRIORITIES } from '@/lib/priorities';
import type {
  FlexibleTask,
  ISODateString,
  RolloverDecisionAction,
} from '@/types/activity';
import type { Category } from '@/types/category';

export interface RolloverReviewModalProps {
  open: boolean;
  todayIso: ISODateString;
  tasks: FlexibleTask[];
  categories?: readonly Category[];
  onResolve: (
    taskId: string,
    action: RolloverDecisionAction,
    targetDate?: ISODateString,
  ) => Promise<void>;
  onClose: () => void;
}

export function RolloverReviewModal({
  open,
  todayIso,
  tasks,
  categories,
  onResolve,
  onClose,
}: RolloverReviewModalProps) {
  const [customDateTaskId, setCustomDateTaskId] = useState<string | null>(null);
  const [customDateValue, setCustomDateValue] = useState<ISODateString>(todayIso);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const todayLabel = format(parseISO(todayIso), 'MMM d');

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleAction = async (
    taskId: string,
    action: RolloverDecisionAction,
    targetDate?: ISODateString,
  ) => {
    setError(null);
    setBusyTaskId(taskId);
    try {
      await onResolve(taskId, action, targetDate);
      if (customDateTaskId === taskId) {
        setCustomDateTaskId(null);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to save rollover decision.',
      );
    } finally {
      setBusyTaskId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Unfinished flexible tasks review"
      onClick={onClose}
    >
      <Card
        elevated
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden shadow-[var(--df-shadow-md)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-border-subtle bg-surface px-5 py-4 shrink-0">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--df-radius-sm)] bg-warning-soft text-warning border border-warning-border">
              <RotateCcw className="h-4.5 w-4.5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-ink-primary">
                  Review Unfinished Tasks
                </h2>
                {tasks.length > 0 && (
                  <Badge tone="accent">{tasks.length} pending</Badge>
                )}
              </div>
              <p className="mt-0.5 text-xs text-ink-secondary leading-relaxed">
                Decide what to do with incomplete flexible tasks from previous days.
                Scheduled events and completed tasks are never included.
              </p>
            </div>
          </div>

          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close unfinished task review"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto bg-surface-muted p-4 sm:p-5 space-y-3">
          {error && (
            <div
              role="alert"
              className="rounded-[var(--df-radius-sm)] border border-danger-border bg-danger-soft px-3 py-2 text-xs font-medium text-danger"
            >
              {error}
            </div>
          )}
          {tasks.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-[var(--df-radius-md)] border border-border-subtle bg-surface px-6 py-10 text-center">
              <CheckCircle2 className="h-9 w-9 text-accent mb-2.5" />
              <p className="text-sm font-semibold text-ink-primary">All caught up</p>
              <p className="mt-1 text-xs text-ink-secondary">
                Every past flexible task has been reviewed.
              </p>
            </div>
          ) : (
            tasks.map((task) => {
              const cat = resolveCategoryDisplay(task.category, categories);
              const priority = PRIORITIES[task.priority] ?? PRIORITIES.medium;
              const duration = formatDuration(task.estimatedMinutes);
              const originalLabel = format(parseISO(task.date), 'EEE, MMM d');
              const isBusy = busyTaskId === task.id;
              const showingCustomPicker = customDateTaskId === task.id;

              return (
                <div
                  key={task.id}
                  data-testid="rollover-task-row"
                  data-task-id={task.id}
                  className="rounded-[var(--df-radius-md)] border border-border-subtle bg-surface p-4 shadow-[var(--df-shadow-xs)] space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-semibold text-ink-primary leading-snug">
                          {task.title}
                        </p>
                        {task.recurrenceSeriesId && (
                          <span
                            className="inline-flex items-center gap-0.5 rounded-full bg-accent-soft px-1.5 py-0.5 text-[10px] font-medium text-accent-text"
                            title="Recurring flexible task occurrence"
                          >
                            <Repeat className="h-2.5 w-2.5" />
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center gap-1 rounded-full bg-subtle px-2 py-0.5 text-[11px] font-medium text-ink-secondary">
                          <Calendar className="h-3 w-3 text-ink-muted" />
                          From {originalLabel}
                        </span>

                        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-secondary">
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: cat.dotVar }}
                          />
                          {cat.label}
                        </span>

                        <span
                          className="rounded-full border px-2 py-0.5 text-[10px] font-semibold"
                          style={{
                            color: priority.colorVar,
                            backgroundColor: priority.bgVar,
                            borderColor: priority.borderVar,
                          }}
                        >
                          {priority.label}
                        </span>

                        {duration && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-subtle px-2 py-0.5 text-[11px] font-medium text-ink-secondary tabular-nums">
                            <Clock className="h-3 w-3 text-ink-muted" />
                            {duration}
                          </span>
                        )}
                      </div>

                      {(task.description || task.notes) && (
                        <p className="text-xs text-ink-muted line-clamp-2 pt-0.5">
                          {task.description || task.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Four Explicit Rollover Decisions (M7.1: Move to Today) */}
                  <div className="flex flex-wrap items-center gap-2 border-t border-border-subtle pt-3">
                    <Button
                      variant="primary"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleAction(task.id, 'move_today')}
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                      <span>Move to Today ({todayLabel})</span>
                    </Button>

                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={isBusy}
                      active={showingCustomPicker}
                      onClick={() => {
                        if (showingCustomPicker) {
                          setCustomDateTaskId(null);
                        } else {
                          setCustomDateTaskId(task.id);
                          setCustomDateValue(todayIso);
                        }
                      }}
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      <span>Custom Date</span>
                    </Button>

                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleAction(task.id, 'keep_original')}
                    >
                      <Pin className="h-3.5 w-3.5" />
                      <span>Keep on {format(parseISO(task.date), 'MMM d')}</span>
                    </Button>

                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => handleAction(task.id, 'discard')}
                      className="text-danger hover:bg-danger-soft hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Discard</span>
                    </Button>
                  </div>

                  {/* Inline Custom Date Picker */}
                  {showingCustomPicker && (
                    <div className="flex flex-wrap items-center gap-2 rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface-muted p-2.5">
                      <label
                        htmlFor={`custom-date-${task.id}`}
                        className="text-xs font-medium text-ink-secondary"
                      >
                        Move to:
                      </label>
                      <input
                        id={`custom-date-${task.id}`}
                        type="date"
                        value={customDateValue}
                        onChange={(e) => setCustomDateValue(e.target.value)}
                        className="rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface px-2.5 py-1 text-xs text-ink-primary tabular-nums focus:border-accent focus:outline-none"
                      />
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={!customDateValue || isBusy}
                        onClick={() =>
                          handleAction(task.id, 'move_custom', customDateValue)
                        }
                      >
                        Confirm Move
                      </Button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end border-t border-border-subtle bg-surface px-5 py-3 shrink-0">
          <Button variant="secondary" size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </Card>
    </div>
  );
}
