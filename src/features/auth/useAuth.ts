import { useCallback, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '@/lib/supabaseClient';

const SESSION_ONLY_FLAG = 'dailyflow:v1:session_only';
const SESSION_ALIVE_FLAG = 'dailyflow:v1:session_alive';

export interface AuthState {
  user: User | null;
  session: Session | null;
  isLoading: boolean;
  isAuthEnabled: boolean;
  isRecoveryMode: boolean;
  authError: string | null;
  authNotice: string | null;
  signIn: (email: string, password: string, rememberMe?: boolean) => Promise<boolean>;
  signUp: (email: string, password: string, displayName?: string) => Promise<boolean>;
  requestPasswordReset: (email: string) => Promise<boolean>;
  updatePassword: (newPassword: string) => Promise<boolean>;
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
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Too many requests. Please wait a moment before trying again.';
  }
  return message;
}

export function useAuth(): AuthState {
  const isAuthEnabled = Boolean(supabase);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(isAuthEnabled);
  const [isRecoveryMode, setIsRecoveryMode] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) {
      setIsLoading(false);
      return;
    }

    let active = true;

    const initSession = async () => {
      try {
        // Respect "Remember me = unchecked" across full browser restarts
        const isSessionOnly =
          window.localStorage.getItem(SESSION_ONLY_FLAG) === '1';
        const isTabAlive =
          window.sessionStorage.getItem(SESSION_ALIVE_FLAG) === '1';

        if (isSessionOnly && !isTabAlive) {
          window.localStorage.removeItem(SESSION_ONLY_FLAG);
          await supabase!.auth.signOut();
          if (active) {
            setSession(null);
            setIsLoading(false);
          }
          return;
        }

        const { data, error } = await supabase!.auth.getSession();
        if (!active) return;
        if (error) {
          setAuthError(normalizeAuthError(error.message));
        }
        setSession(data.session ?? null);
      } catch (err) {
        if (!active) return;
        setAuthError(
          normalizeAuthError(err instanceof Error ? err.message : 'Session check failed'),
        );
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void initSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoveryMode(true);
      } else if (event === 'SIGNED_OUT') {
        setIsRecoveryMode(false);
      }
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

  const signIn = useCallback(
    async (email: string, password: string, rememberMe = true): Promise<boolean> => {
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

        if (rememberMe) {
          window.localStorage.removeItem(SESSION_ONLY_FLAG);
          window.sessionStorage.removeItem(SESSION_ALIVE_FLAG);
        } else {
          window.localStorage.setItem(SESSION_ONLY_FLAG, '1');
          window.sessionStorage.setItem(SESSION_ALIVE_FLAG, '1');
        }
        return true;
      } catch (err) {
        setAuthError(
          normalizeAuthError(err instanceof Error ? err.message : 'Sign-in failed'),
        );
        return false;
      }
    },
    [],
  );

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
            emailRedirectTo: `${window.location.origin}/login`,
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

  const requestPasswordReset = useCallback(async (email: string): Promise<boolean> => {
    if (!supabase) return false;
    setAuthError(null);
    setAuthNotice(null);

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: `${window.location.origin}/forgot-password`,
      });
      if (error) {
        setAuthError(normalizeAuthError(error.message));
        return false;
      }
      setAuthNotice(
        'If an account exists for that email, a password reset link has been sent. Check your inbox.',
      );
      return true;
    } catch (err) {
      setAuthError(
        normalizeAuthError(
          err instanceof Error ? err.message : 'Unable to send recovery email',
        ),
      );
      return false;
    }
  }, []);

  const updatePassword = useCallback(async (newPassword: string): Promise<boolean> => {
    if (!supabase) return false;
    setAuthError(null);
    setAuthNotice(null);

    try {
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        setAuthError(normalizeAuthError(error.message));
        return false;
      }
      setIsRecoveryMode(false);
      setAuthNotice('Your password has been updated.');
      return true;
    } catch (err) {
      setAuthError(
        normalizeAuthError(
          err instanceof Error ? err.message : 'Unable to update password',
        ),
      );
      return false;
    }
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    setAuthError(null);
    setAuthNotice(null);
    window.localStorage.removeItem(SESSION_ONLY_FLAG);
    window.sessionStorage.removeItem(SESSION_ALIVE_FLAG);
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
    isRecoveryMode,
    authError,
    authNotice,
    signIn,
    signUp,
    requestPasswordReset,
    updatePassword,
    signOut,
    clearFeedback,
  };
}
