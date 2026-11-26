import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ISODateString } from '@/types/activity';

const MOBILE_MEDIA_QUERY = '(max-width: 1023px)';
const SCROLL_HYSTERESIS_PX = 24;
const PROGRAMMATIC_LOCK_MS = 700;

interface UseMobileActiveDayOptions {
  visibleIsos: readonly ISODateString[];
  disabled?: boolean;
}

export interface UseMobileActiveDayResult {
  activeMobileIso: ISODateString | undefined;
  scrollToDay: (isoDate: ISODateString, behavior?: ScrollBehavior) => void;
  setActiveDayImmediate: (isoDate: ISODateString) => void;
}

function getStickyHeaderBottom(): number {
  if (typeof document === 'undefined') return 180;
  const header = document.querySelector<HTMLElement>('header[data-calendar-header="true"]');
  if (!header) return 180;
  const rect = header.getBoundingClientRect();
  return rect.bottom > 0 ? rect.bottom : 180;
}

function scrollElementBelowHeader(el: HTMLElement, behavior: ScrollBehavior): void {
  const headerBottom = getStickyHeaderBottom();
  const rect = el.getBoundingClientRect();
  const targetTop = Math.max(0, Math.round(rect.top + window.scrollY - headerBottom - 12));
  window.scrollTo({ top: targetTop, behavior });
}

/**
 * Tracks which day card (`#day-YYYY-MM-DD`) is currently primary in the mobile viewport
 * using IntersectionObserver + rAF-throttled visible-area evaluation with hysteresis.
 *
 * Also coordinates programmatic jumps (date-strip taps & TODAY button) so smooth scrolling
 * across intermediate days never causes active-day flicker.
 */
export function useMobileActiveDay({
  visibleIsos,
  disabled = false,
}: UseMobileActiveDayOptions): UseMobileActiveDayResult {
  const visibleKey = useMemo(() => visibleIsos.join(','), [visibleIsos]);
  const [activeMobileIso, setActiveMobileIso] = useState<ISODateString | undefined>(
    () => visibleIsos[0],
  );

  const activeRef = useRef<ISODateString | undefined>(activeMobileIso);
  activeRef.current = activeMobileIso;

  const lockUntilRef = useRef<number>(0);
  const pendingScrollRef = useRef<{ iso: ISODateString; behavior: ScrollBehavior } | null>(
    null,
  );
  const [pendingScrollTick, setPendingScrollTick] = useState(0);

  // Keep activeMobileIso valid when visible date window changes
  useEffect(() => {
    if (visibleIsos.length === 0) return;
    if (pendingScrollRef.current && visibleIsos.includes(pendingScrollRef.current.iso)) {
      return;
    }
    setActiveMobileIso((prev) =>
      prev && visibleIsos.includes(prev) ? prev : visibleIsos[0],
    );
  }, [visibleKey, visibleIsos]);

  const setActiveDayImmediate = useCallback((isoDate: ISODateString) => {
    activeRef.current = isoDate;
    setActiveMobileIso(isoDate);
  }, []);

  const scrollToDay = useCallback(
    (isoDate: ISODateString, behavior: ScrollBehavior = 'smooth') => {
      lockUntilRef.current = Date.now() + PROGRAMMATIC_LOCK_MS;
      activeRef.current = isoDate;
      setActiveMobileIso(isoDate);

      if (typeof window === 'undefined') return;
      const el = document.getElementById(`day-${isoDate}`);
      if (el && visibleIsos.includes(isoDate)) {
        pendingScrollRef.current = null;
        if (window.matchMedia(MOBILE_MEDIA_QUERY).matches) {
          scrollElementBelowHeader(el, behavior);
        }
        return;
      }

      // Target date is about to mount after a calendar window update (e.g., TODAY from another week)
      pendingScrollRef.current = { iso: isoDate, behavior };
      setPendingScrollTick((n) => n + 1);
    },
    [visibleIsos],
  );

  // Flush deferred scroll once target day card mounts in the DOM
  useEffect(() => {
    const pending = pendingScrollRef.current;
    if (!pending) return;
    if (!visibleIsos.includes(pending.iso)) return;

    let rafId = 0;
    rafId = window.requestAnimationFrame(() => {
      const el = document.getElementById(`day-${pending.iso}`);
      if (!el) return;
      pendingScrollRef.current = null;
      lockUntilRef.current = Date.now() + PROGRAMMATIC_LOCK_MS;
      activeRef.current = pending.iso;
      setActiveMobileIso(pending.iso);
      if (window.matchMedia(MOBILE_MEDIA_QUERY).matches) {
        scrollElementBelowHeader(el, pending.behavior);
      }
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [visibleKey, visibleIsos, pendingScrollTick]);

  // Observe visible day sections on mobile viewports (< 1024px)
  useEffect(() => {
    if (disabled || visibleIsos.length === 0 || typeof window === 'undefined') {
      return;
    }

    const mql = window.matchMedia(MOBILE_MEDIA_QUERY);
    let rafId: number | null = null;

    const evaluatePrimaryDay = () => {
      rafId = null;
      if (!mql.matches) return;
      if (Date.now() < lockUntilRef.current) return;

      const docEl = document.documentElement;
      const scrollY = window.scrollY;
      const viewportHeight = window.innerHeight;

      // Clean boundary guarantees at very top and very bottom of the page
      if (scrollY <= 16) {
        const firstIso = visibleIsos[0];
        if (firstIso && activeRef.current !== firstIso) {
          activeRef.current = firstIso;
          setActiveMobileIso(firstIso);
        }
        return;
      }

      if (scrollY + viewportHeight >= docEl.scrollHeight - 16) {
        const lastIso = visibleIsos[visibleIsos.length - 1];
        if (lastIso && activeRef.current !== lastIso) {
          activeRef.current = lastIso;
          setActiveMobileIso(lastIso);
        }
        return;
      }

      const viewportTop = getStickyHeaderBottom();
      const usableHeight = Math.max(120, viewportHeight - viewportTop);
      const focusLine = viewportTop + usableHeight * 0.25;

      let bestIso: ISODateString | null = null;
      let bestScore = -1;
      let currentScore = -1;
      let currentCoversFocus = false;

      for (const iso of visibleIsos) {
        const el = document.getElementById(`day-${iso}`);
        if (!el) continue;

        const rect = el.getBoundingClientRect();
        const visibleTop = Math.max(rect.top, viewportTop);
        const visibleBottom = Math.min(rect.bottom, viewportHeight);
        const visiblePx = Math.max(0, visibleBottom - visibleTop);
        if (visiblePx <= 0) continue;

        const coversFocus = rect.top <= focusLine && rect.bottom >= focusLine;
        const score = visiblePx + (coversFocus ? 32 : 0);

        if (iso === activeRef.current) {
          currentScore = score;
          currentCoversFocus = coversFocus;
        }

        if (score > bestScore) {
          bestScore = score;
          bestIso = iso;
        }
      }

      if (!bestIso || bestIso === activeRef.current) return;

      // Hysteresis: prevent flickering between two partially visible day cards
      if (
        currentCoversFocus &&
        currentScore > 0 &&
        bestScore - currentScore < SCROLL_HYSTERESIS_PX
      ) {
        return;
      }

      activeRef.current = bestIso;
      setActiveMobileIso(bestIso);
    };

    const scheduleEvaluate = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(evaluatePrimaryDay);
    };

    const elements = visibleIsos
      .map((iso) => document.getElementById(`day-${iso}`))
      .filter((el): el is HTMLElement => Boolean(el));

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined' && elements.length > 0) {
      observer = new IntersectionObserver(scheduleEvaluate, {
        threshold: [0, 0.15, 0.35, 0.55, 0.75, 1],
      });
      for (const el of elements) {
        observer.observe(el);
      }
    }

    const clearProgrammaticLock = () => {
      lockUntilRef.current = 0;
    };

    window.addEventListener('wheel', clearProgrammaticLock, { passive: true });
    window.addEventListener('touchstart', clearProgrammaticLock, { passive: true });
    window.addEventListener('scroll', scheduleEvaluate, { passive: true });
    window.addEventListener('resize', scheduleEvaluate, { passive: true });
    mql.addEventListener('change', scheduleEvaluate);

    scheduleEvaluate();

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('wheel', clearProgrammaticLock);
      window.removeEventListener('touchstart', clearProgrammaticLock);
      window.removeEventListener('scroll', scheduleEvaluate);
      window.removeEventListener('resize', scheduleEvaluate);
      mql.removeEventListener('change', scheduleEvaluate);
    };
  }, [disabled, visibleKey, visibleIsos]);

  return {
    activeMobileIso,
    scrollToDay,
    setActiveDayImmediate,
  };
}
