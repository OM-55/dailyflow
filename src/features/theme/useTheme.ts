import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabaseClient';
import type { ThemeMode, ThemePreference } from '@/types/calendar';

export const THEME_STORAGE_KEY = 'dailyflow:v1:theme';

function readStoredPreference(): ThemePreference | null {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'light' || raw === 'dark' || raw === 'system') {
      return raw;
    }
    return null;
  } catch {
    return null;
  }
}

function getSystemTheme(): ThemeMode {
  if (typeof window === 'undefined' || !window.matchMedia) return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function resolveTheme(pref: ThemePreference): ThemeMode {
  return pref === 'system' ? getSystemTheme() : pref;
}

function applyThemeToDocument(mode: ThemeMode) {
  document.documentElement.dataset.theme = mode;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', mode === 'dark' ? '#111110' : '#efece6');
  }
}

export interface ThemeState {
  preference: ThemePreference;
  resolvedTheme: ThemeMode;
  setPreference: (pref: ThemePreference) => void;
  toggleTheme: () => void;
}

export function useTheme(userId: string | null): ThemeState {
  const [preference, setPreferenceState] = useState<ThemePreference>(
    () => readStoredPreference() ?? 'light',
  );
  const [resolvedTheme, setResolvedTheme] = useState<ThemeMode>(() =>
    resolveTheme(readStoredPreference() ?? 'light'),
  );

  // Apply resolved theme immediately and listen for OS system changes when set to 'system'
  useEffect(() => {
    const nextResolved = resolveTheme(preference);
    setResolvedTheme(nextResolved);
    applyThemeToDocument(nextResolved);

    if (preference !== 'system' || !window.matchMedia) return;

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => {
      const updated = mediaQuery.matches ? 'dark' : 'light';
      setResolvedTheme(updated);
      applyThemeToDocument(updated);
    };
    mediaQuery.addEventListener('change', handleChange);
    return () => mediaQuery.removeEventListener('change', handleChange);
  }, [preference]);

  // Pull cloud theme preference on login if no explicit local choice was set yet,
  // or synchronize cloud profile preference across devices.
  useEffect(() => {
    if (!supabase || !userId) return;

    let active = true;
    const hasLocalPreference = readStoredPreference() !== null;

    supabase
      .from('profiles')
      .select('preferred_theme')
      .eq('id', userId)
      .maybeSingle()
      .then(({ data }) => {
        if (!active || !data) return;
        const cloudTheme = data.preferred_theme as ThemeMode | undefined;
        if ((cloudTheme === 'light' || cloudTheme === 'dark') && !hasLocalPreference) {
          try {
            window.localStorage.setItem(THEME_STORAGE_KEY, cloudTheme);
          } catch {
            // ignore storage errors
          }
          setPreferenceState(cloudTheme);
        }
      });

    return () => {
      active = false;
    };
  }, [userId]);

  const persistCloudTheme = useCallback(
    (mode: ThemeMode) => {
      if (!supabase || !userId || !navigator.onLine) return;
      void supabase
        .from('profiles')
        .update({ preferred_theme: mode })
        .eq('id', userId)
        .then(() => undefined);
    },
    [userId],
  );

  const setPreference = useCallback(
    (nextPref: ThemePreference) => {
      setPreferenceState(nextPref);
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, nextPref);
      } catch {
        // ignore storage errors
      }
      if (nextPref === 'light' || nextPref === 'dark') {
        persistCloudTheme(nextPref);
      }
    },
    [persistCloudTheme],
  );

  const toggleTheme = useCallback(() => {
    const nextMode: ThemeMode = resolvedTheme === 'light' ? 'dark' : 'light';
    setPreference(nextMode);
  }, [resolvedTheme, setPreference]);

  return {
    preference,
    resolvedTheme,
    setPreference,
    toggleTheme,
  };
}
