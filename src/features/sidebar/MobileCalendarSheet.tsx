import { useEffect } from 'react';
import { X } from 'lucide-react';
import { Button, Card } from '@/components/ui';
import type { CalendarNavigationState } from '@/features/calendar/useCalendarState';
import type { ISODateString } from '@/types/activity';
import { MiniCalendar } from './MiniCalendar';

export interface MobileCalendarSheetProps {
  open: boolean;
  onClose: () => void;
  calendar: CalendarNavigationState;
  scheduledDates?: ReadonlySet<ISODateString>;
  onGoToToday?: () => void;
  onSelectDate?: (date: Date) => void;
}

export function MobileCalendarSheet({
  open,
  onClose,
  calendar,
  scheduledDates,
  onGoToToday,
  onSelectDate,
}: MobileCalendarSheetProps) {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/40 p-3 pt-16 backdrop-blur-[2px] lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label="Choose a date"
      onClick={onClose}
    >
      <Card
        elevated
        className="w-full max-w-sm p-4 shadow-[var(--df-shadow-md)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between border-b border-border-subtle pb-2.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
            Jump to Date
          </span>
          <Button
            variant="ghost"
            size="icon"
            onClick={onClose}
            aria-label="Close monthly calendar"
            className="h-7 w-7"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>

        <MiniCalendar
          month={calendar.miniCalendarMonth}
          today={calendar.today}
          selectedStartDate={calendar.startDate}
          rangeEndDate={calendar.endDate}
          scheduledDates={scheduledDates}
          onSelectDate={(date) => {
            if (onSelectDate) {
              onSelectDate(date);
            } else {
              calendar.selectDate(date);
            }
            onClose();
          }}
          onPreviousMonth={calendar.goToPreviousMonth}
          onNextMonth={calendar.goToNextMonth}
        />

        <div className="mt-3.5 flex justify-end border-t border-border-subtle pt-3">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              if (onGoToToday) {
                onGoToToday();
              } else {
                calendar.goToToday();
              }
              onClose();
            }}
          >
            Jump to Today
          </Button>
        </div>
      </Card>
    </div>
  );
}
