import { useCallback, useMemo, useState } from 'react';
import {
  addDays,
  addMonths,
  isSameDay,
  startOfDay,
  startOfMonth,
  subDays,
  subMonths,
} from 'date-fns';
import type { DayRange } from '@/types/calendar';
import {
  formatDateRangeSubtitle,
  formatHeaderMonthYear,
  getVisibleDates,
  isDateInVisibleRange,
} from './dateUtils';

export interface CalendarNavigationState {
  today: Date;
  startDate: Date;
  endDate: Date;
  dayRange: DayRange;
  visibleDates: Date[];
  miniCalendarMonth: Date;
  headerMonthYear: string;
  rangeSubtitle: string;
  isTodayInView: boolean;
  isStartToday: boolean;
  setDayRange: (range: DayRange) => void;
  goToNextDay: () => void;
  goToPreviousDay: () => void;
  goToNextRange: () => void;
  goToPreviousRange: () => void;
  goToToday: () => void;
  selectDate: (date: Date) => void;
  goToNextMonth: () => void;
  goToPreviousMonth: () => void;
}

export function useCalendarState(initialRange: DayRange = 5): CalendarNavigationState {
  const [today, setToday] = useState<Date>(() => startOfDay(new Date()));
  const [startDate, setStartDate] = useState<Date>(() => startOfDay(new Date()));
  const [dayRange, setDayRangeState] = useState<DayRange>(initialRange);
  const [miniCalendarMonth, setMiniCalendarMonth] = useState<Date>(() =>
    startOfMonth(new Date()),
  );

  const visibleDates = useMemo(
    () => getVisibleDates(startDate, dayRange),
    [startDate, dayRange],
  );

  const endDate = visibleDates[visibleDates.length - 1];

  const headerMonthYear = useMemo(
    () => formatHeaderMonthYear(visibleDates),
    [visibleDates],
  );

  const rangeSubtitle = useMemo(
    () => formatDateRangeSubtitle(visibleDates),
    [visibleDates],
  );

  const isTodayInView = useMemo(
    () => isDateInVisibleRange(today, startDate, endDate),
    [today, startDate, endDate],
  );

  const isStartToday = useMemo(() => isSameDay(startDate, today), [startDate, today]);

  const setDayRange = useCallback((range: DayRange) => {
    // Always preserves the current starting date
    setDayRangeState(range);
  }, []);

  const goToNextDay = useCallback(() => {
    setStartDate((prev) => {
      const next = addDays(prev, 1);
      setMiniCalendarMonth(startOfMonth(next));
      return next;
    });
  }, []);

  const goToPreviousDay = useCallback(() => {
    setStartDate((prev) => {
      const previous = subDays(prev, 1);
      setMiniCalendarMonth(startOfMonth(previous));
      return previous;
    });
  }, []);

  const goToNextRange = useCallback(() => {
    setStartDate((prev) => {
      const next = addDays(prev, dayRange);
      setMiniCalendarMonth(startOfMonth(next));
      return next;
    });
  }, [dayRange]);

  const goToPreviousRange = useCallback(() => {
    setStartDate((prev) => {
      const previous = subDays(prev, dayRange);
      setMiniCalendarMonth(startOfMonth(previous));
      return previous;
    });
  }, [dayRange]);

  const goToToday = useCallback(() => {
    const currentToday = startOfDay(new Date());
    setToday(currentToday);
    setStartDate(currentToday);
    setMiniCalendarMonth(startOfMonth(currentToday));
  }, []);

  const selectDate = useCallback((date: Date) => {
    const normalized = startOfDay(date);
    setStartDate(normalized);
    setMiniCalendarMonth(startOfMonth(normalized));
  }, []);

  const goToNextMonth = useCallback(() => {
    setMiniCalendarMonth((prev) => addMonths(prev, 1));
  }, []);

  const goToPreviousMonth = useCallback(() => {
    setMiniCalendarMonth((prev) => subMonths(prev, 1));
  }, []);

  return {
    today,
    startDate,
    endDate,
    dayRange,
    visibleDates,
    miniCalendarMonth,
    headerMonthYear,
    rangeSubtitle,
    isTodayInView,
    isStartToday,
    setDayRange,
    goToNextDay,
    goToPreviousDay,
    goToNextRange,
    goToPreviousRange,
    goToToday,
    selectDate,
    goToNextMonth,
    goToPreviousMonth,
  };
}
