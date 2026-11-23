import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Moon, Sun } from 'lucide-react';
import { Button, Card } from '@/components/ui';
import type { ThemeMode } from '@/types/calendar';

export interface AuthLayoutProps {
  title: string;
  subtitle: string;
  theme: ThemeMode;
  onToggleTheme: () => void;
  children: ReactNode;
  footer?: ReactNode;
}

export function AuthLayout({
  title,
  subtitle,
  theme,
  onToggleTheme,
  children,
  footer,
}: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen w-full flex-col bg-canvas text-ink-primary transition-colors duration-200">
      {/* Top Bar */}
      <header className="w-full border-b border-border-subtle bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-ink-primary hover:opacity-90 transition-opacity"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-[var(--df-radius-sm)] bg-accent text-ink-inverse shadow-[var(--df-shadow-xs)]">
              <CalendarDays className="h-4 w-4" />
            </div>
            <span className="text-base font-semibold tracking-tight">DailyFlow</span>
          </Link>

          <div className="flex items-center gap-2">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 rounded-[var(--df-radius-sm)] px-3 py-1.5 text-xs font-medium text-ink-secondary hover:bg-subtle hover:text-ink-primary transition-colors"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to Home</span>
            </Link>
            <Button
              variant="secondary"
              size="icon"
              onClick={onToggleTheme}
              aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
            >
              {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </Button>
          </div>
        </div>
      </header>

      {/* Main Centered Auth Card */}
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        <div className="w-full max-w-md space-y-5">
          <div className="text-center">
            <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
              {title}
            </h1>
            <p className="mt-1.5 text-sm text-ink-secondary">{subtitle}</p>
          </div>

          <Card elevated className="p-6 shadow-[var(--df-shadow-md)]">
            {children}
          </Card>

          {footer && (
            <div className="text-center text-xs text-ink-secondary">{footer}</div>
          )}
        </div>
      </main>
    </div>
  );
}
