import { useEffect } from 'react';

export interface CalendarKeyboardNavOptions {
  /** Disable shortcuts when modals, dialogs, or drag-and-drop are active. */
  disabled: boolean;
  onPreviousDay: () => void;
  onNextDay: () => void;
  onPreviousRange: () => void;
  onNextRange: () => void;
}

function isInteractiveTypingOrControlTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;

  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'OPTION') {
    return true;
  }

  if (target.isContentEditable) return true;

  // Never interfere with drag handles, dialogs, menus, comboboxes, or editable regions
  if (
    target.closest(
      '[contenteditable="true"], [role="textbox"], [role="combobox"], [role="listbox"], [role="menu"], [role="dialog"], [data-testid="drag-handle"]',
    )
  ) {
    return true;
  }

  return false;
}

/**
 * Desktop-only keyboard navigation for the DailyFlow calendar:
 * - ArrowLeft: previous day (-1)
 * - ArrowRight: next day (+1)
 * - Shift + ArrowLeft: jump backward by full visible window (-3 / -5 / -7)
 * - Shift + ArrowRight: jump forward by full visible window (+3 / +5 / +7)
 */
export function useCalendarKeyboardNav({
  disabled,
  onPreviousDay,
  onNextDay,
  onPreviousRange,
  onNextRange,
}: CalendarKeyboardNavOptions): void {
  useEffect(() => {
    if (disabled) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;

      // Never intercept browser/system modifier chords (e.g. Alt+Left, Cmd+Left)
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      // Desktop viewports only (keep mobile touch navigation independent)
      if (window.innerWidth < 1024) return;

      // Never intercept typing, dropdowns, date pickers, dialogs, or drag handles
      if (isInteractiveTypingOrControlTarget(event.target)) return;

      event.preventDefault();

      if (event.key === 'ArrowLeft') {
        if (event.shiftKey) {
          onPreviousRange();
        } else {
          onPreviousDay();
        }
      } else if (event.key === 'ArrowRight') {
        if (event.shiftKey) {
          onNextRange();
        } else {
          onNextDay();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [disabled, onPreviousDay, onNextDay, onPreviousRange, onNextRange]);
}
