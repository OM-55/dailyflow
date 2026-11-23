import { useCallback, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabaseClient';

export interface AuthState {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  isAuthEnabled: boolean;
  authError: string | null;
  authNotice: string | null;
  signIn: (email: string, password: string) => Promise<boolean>;
  signUp: (email: string, password: string, displayName?: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  clearFeedback: () => void;
}

function normalizeAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return 'Unable to reach DailyFlow Cloud. Check your internet connection and try again.';
  }
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password. Please try again.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please confirm your email address using the link sent to your inbox before signing in.';
  }
  if (lower.includes('user already registered')) {
    return 'An account with this email already exists. Try signing in instead.';
  }
  return message;
}

export function useAuth(): AuthState {
  const isAuthEnabled = Boolean(supabase);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(isAuthEnabled);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) {
      setIsLoading(false);
      return;
    }

    let active = true;

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!active) return;
        if (error) {
          setAuthError(normalizeAuthError(error.message));
        }
        setSession(data.session ?? null);
      })
      .catch((err) => {
        if (!active) return;
        setAuthError(
          normalizeAuthError(err instanceof Error ? err.message : 'Session check failed'),
        );
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      setSession(nextSession ?? null);
      setIsLoading(false);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const clearFeedback = useCallback(() => {
    setAuthError(null);
    setAuthNotice(null);
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<boolean> => {
    if (!supabase) return false;
    setAuthError(null);
    setAuthNotice(null);

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) {
        setAuthError(normalizeAuthError(error.message));
        return false;
      }
      return true;
    } catch (err) {
      setAuthError(
        normalizeAuthError(err instanceof Error ? err.message : 'Sign-in failed'),
      );
      return false;
    }
  }, []);

  const signUp = useCallback(
    async (email: string, password: string, displayName?: string): Promise<boolean> => {
      if (!supabase) return false;
      setAuthError(null);
      setAuthNotice(null);

      try {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: displayName?.trim()
              ? { display_name: displayName.trim() }
              : undefined,
          },
        });

        if (error) {
          setAuthError(normalizeAuthError(error.message));
          return false;
        }

        if (data.user && !data.session) {
          setAuthNotice(
            'Account created! Check your email to confirm your address, then sign in.',
          );
        }
        return true;
      } catch (err) {
        setAuthError(
          normalizeAuthError(err instanceof Error ? err.message : 'Registration failed'),
        );
        return false;
      }
    },
    [],
  );

  const signOut = useCallback(async () => {
    if (!supabase) return;
    setAuthError(null);
    setAuthNotice(null);
    const { error } = await supabase.auth.signOut();
    if (error) {
      setAuthError(normalizeAuthError(error.message));
    }
  }, []);

  return {
    user: session?.user ?? null,
    session,
    isLoading,
    isAuthEnabled,
    authError,
    authNotice,
    signIn,
    signUp,
    signOut,
    clearFeedback,
  };
}
