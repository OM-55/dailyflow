import { useEffect, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { Button } from '@/components/ui';
import type { ThemeMode } from '@/types/calendar';
import { AuthLayout } from './AuthLayout';
import type { AuthState } from './useAuth';

export interface LoginPageProps {
  auth: AuthState;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export function LoginPage({ auth, theme, onToggleTheme }: LoginPageProps) {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    auth.clearFeedback();
  }, [auth.clearFeedback]);

  // Authenticated users visiting /login redirect cleanly to /app
  if (!auth.isLoading && auth.user && !auth.isRecoveryMode) {
    return <Navigate to="/app" replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!email.trim()) {
      setLocalError('Please enter your email address.');
      return;
    }
    if (password.length < 6) {
      setLocalError('Password must be at least 6 characters.');
      return;
    }

    setIsSubmitting(true);
    try {
      const ok = await auth.signIn(email, password, rememberMe);
      if (ok) {
        navigate('/app', { replace: true });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const displayedError = localError ?? auth.authError;
  const inputBase =
    'w-full rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface-muted pl-9 pr-10 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none transition-colors';

  return (
    <AuthLayout
      title="Welcome back"
      subtitle="Sign in to access your DailyFlow calendar across devices."
      theme={theme}
      onToggleTheme={onToggleTheme}
      footer={
        <p>
          New to DailyFlow?{' '}
          <Link
            to="/signup"
            className="font-semibold text-accent-text hover:underline"
          >
            Create an account
          </Link>
        </p>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label
            htmlFor="login-email"
            className="mb-1.5 block text-xs font-semibold text-ink-secondary"
          >
            Email
          </label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="email"
              required
              className={inputBase}
            />
          </div>
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label
              htmlFor="login-password"
              className="block text-xs font-semibold text-ink-secondary"
            >
              Password
            </label>
            <Link
              to="/forgot-password"
              className="text-xs font-medium text-accent-text hover:underline"
            >
              Forgot password?
            </Link>
          </div>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
            <input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              autoComplete="current-password"
              required
              className={inputBase}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-ink-muted hover:text-ink-primary cursor-pointer"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-ink-secondary cursor-pointer select-none">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            className="h-4 w-4 rounded accent-[var(--df-accent)] cursor-pointer"
          />
          <span>Keep me signed in on this device</span>
        </label>

        {displayedError && (
          <div
            role="alert"
            data-testid="auth-error"
            className="rounded-[var(--df-radius-sm)] border border-danger-border bg-danger-soft px-3 py-2.5 text-xs font-medium text-danger"
          >
            {displayedError}
          </div>
        )}

        <Button
          type="submit"
          variant="primary"
          size="md"
          disabled={isSubmitting}
          className="w-full justify-center h-10"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Signing in...</span>
            </>
          ) : (
            <span>Sign In</span>
          )}
        </Button>
      </form>
    </AuthLayout>
  );
}
