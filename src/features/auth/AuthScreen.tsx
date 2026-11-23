import { useState } from 'react';
import { CalendarDays, CheckCircle2, Loader2, Lock, Mail, Moon, Sun, User } from 'lucide-react';
import { Button, Card, SegmentedControl } from '@/components/ui';
import type { ThemeMode } from '@/types/calendar';
import type { AuthState } from './useAuth';

type AuthMode = 'login' | 'register';

const MODE_OPTIONS = [
  { value: 'login' as const, label: 'Sign In' },
  { value: 'register' as const, label: 'Create Account' },
];

export interface AuthScreenProps {
  auth: AuthState;
  theme: ThemeMode;
  onToggleTheme: () => void;
}

export function AuthScreen({ auth, theme, onToggleTheme }: AuthScreenProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSwitchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setLocalError(null);
    auth.clearFeedback();
  };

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
      if (mode === 'login') {
        await auth.signIn(email, password);
      } else {
        const ok = await auth.signUp(email, password, displayName);
        if (ok) {
          setPassword('');
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const displayedError = localError ?? auth.authError;
  const inputBase =
    'w-full rounded-[var(--df-radius-sm)] border border-border-subtle bg-surface-muted pl-9 pr-3 py-2.5 text-sm text-ink-primary placeholder:text-ink-muted focus:border-accent focus:bg-surface focus:outline-none transition-colors';

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center bg-canvas px-4 py-10 text-ink-primary transition-colors duration-200">
      {/* Top-right theme switcher */}
      <div className="fixed top-4 right-4">
        <Button
          variant="secondary"
          size="icon"
          onClick={onToggleTheme}
          aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
        >
          {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
        </Button>
      </div>

      <div className="w-full max-w-md space-y-6">
        {/* Brand mark */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-[var(--df-radius-md)] bg-accent text-ink-inverse shadow-[var(--df-shadow-md)]">
            <CalendarDays className="h-6 w-6" />
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-ink-primary">
            DailyFlow
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Flexible daily planning, synced securely across your devices
          </p>
        </div>

        {/* Auth Card */}
        <Card elevated className="p-6 shadow-[var(--df-shadow-md)] space-y-5">
          <SegmentedControl<AuthMode>
            options={MODE_OPTIONS}
            value={mode}
            onChange={handleSwitchMode}
            ariaLabel="Authentication mode"
            fullWidth
          />

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            {mode === 'register' && (
              <div>
                <label
                  htmlFor="auth-display-name"
                  className="mb-1.5 block text-xs font-semibold text-ink-secondary"
                >
                  Name (optional)
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                  <input
                    id="auth-display-name"
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Alex"
                    autoComplete="name"
                    className={inputBase}
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="mb-1.5 block text-xs font-semibold text-ink-secondary"
              >
                Email
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                <input
                  id="auth-email"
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
              <label
                htmlFor="auth-password"
                className="mb-1.5 block text-xs font-semibold text-ink-secondary"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                <input
                  id="auth-password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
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
                  <span>{mode === 'login' ? 'Signing in...' : 'Creating account...'}</span>
                </>
              ) : (
                <span>{mode === 'login' ? 'Sign In' : 'Create Account'}</span>
              )}
            </Button>
          </form>
        </Card>

        <p className="text-center text-xs text-ink-muted">
          Protected with Supabase Auth & Row Level Security — only you can access your plans.
        </p>
      </div>
    </div>
  );
}
