import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { Button } from '@/components/ui';
import type { ThemeMode } from '@/types/calendar';
import { AuthLayout } from './AuthLayout';
import type { AuthState } from './useAuth';

export interface ForgotPasswordPageProps {
  auth: AuthState;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export function ForgotPasswordPage({
  auth,
  theme,
  onToggleTheme,
}: ForgotPasswordPageProps) {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    auth.clearFeedback();
  }, [auth.clearFeedback]);

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (!email.trim() || !email.includes('@')) {
      setLocalError('Please enter a valid email address.');
      return;
    }

    setIsSubmitting(true);
    try {
      await auth.requestPasswordReset(email);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (newPassword.length < 6) {
      setLocalError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }

    setIsSubmitting(true);
    try {
      const ok = await auth.updatePassword(newPassword);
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
      title={auth.isRecoveryMode ? 'Set a new password' : 'Reset your password'}
      subtitle={
        auth.isRecoveryMode
          ? 'Enter a new password for your DailyFlow account.'
          : 'Enter your email and we will send a Supabase password recovery link.'
      }
      theme={theme}
      onToggleTheme={onToggleTheme}
      footer={
        <p>
          Remembered your password?{' '}
          <Link to="/login" className="font-semibold text-accent-text hover:underline">
            Return to Sign In
          </Link>
        </p>
      }
    >
      {auth.isRecoveryMode ? (
        <form onSubmit={handleUpdatePassword} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="reset-new-password"
              className="mb-1.5 block text-xs font-semibold text-ink-secondary"
            >
              New Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                id="reset-new-password"
                type={showPassword ? 'text' : 'password'}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="At least 6 characters"
                autoComplete="new-password"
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

          <div>
            <label
              htmlFor="reset-confirm-password"
              className="mb-1.5 block text-xs font-semibold text-ink-secondary"
            >
              Confirm New Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                id="reset-confirm-password"
                type={showPassword ? 'text' : 'password'}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your new password"
                autoComplete="new-password"
                required
                className={inputBase}
              />
            </div>
          </div>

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
                <span>Updating password...</span>
              </>
            ) : (
              <span>Update Password</span>
            )}
          </Button>
        </form>
      ) : (
        <form onSubmit={handleRequestReset} className="space-y-4" noValidate>
          <div>
            <label
              htmlFor="forgot-email"
              className="mb-1.5 block text-xs font-semibold text-ink-secondary"
            >
              Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                id="forgot-email"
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

          {displayedError && (
            <div
              role="alert"
              data-testid="auth-error"
              className="rounded-[var(--df-radius-sm)] border border-danger-border bg-danger-soft px-3 py-2.5 text-xs font-medium text-danger"
            >
              {displayedError}
            </div>
          )}

          {auth.authNotice && (
            <div
              role="status"
              data-testid="auth-notice"
              className="flex items-start gap-2 rounded-[var(--df-radius-sm)] border border-border-today bg-accent-soft px-3 py-2.5 text-xs font-medium text-accent-text"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{auth.authNotice}</span>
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
                <span>Sending reset link...</span>
              </>
            ) : (
              <span>Send Recovery Link</span>
            )}
          </Button>
        </form>
      )}
    </AuthLayout>
  );
}
