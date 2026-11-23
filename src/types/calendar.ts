import type { ISODateString } from './activity';

export type DayRange = 3 | 5 | 7;

export type ThemeMode = 'light' | 'dark';

export type ThemePreference = ThemeMode | 'system';

export interface CalendarViewState {
  anchorDate: ISODateString;
  dayRange: DayRange;
}
