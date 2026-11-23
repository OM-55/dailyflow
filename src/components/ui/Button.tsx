import type { ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

type ButtonVariant = 'primary' | 'secondary' | 'subtle' | 'ghost';
type ButtonSize = 'sm' | 'md' | 'icon';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  active?: boolean;
}

const variantClasses: Record<ButtonVariant, string> = {
  primary:
    'bg-accent text-ink-inverse border border-transparent hover:bg-accent-hover active:scale-[0.98] shadow-[var(--df-shadow-xs)]',
  secondary:
    'bg-surface text-ink-primary border border-border-subtle hover:bg-surface-muted hover:border-border-strong active:bg-subtle shadow-[var(--df-shadow-xs)]',
  subtle:
    'bg-subtle text-ink-primary border border-transparent hover:bg-hover active:scale-[0.98]',
  ghost:
    'bg-transparent text-ink-secondary border border-transparent hover:bg-subtle hover:text-ink-primary active:bg-hover',
};

const sizeClasses: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5 rounded-[var(--df-radius-sm)]',
  md: 'h-9 px-3.5 text-sm gap-2 rounded-[var(--df-radius-sm)]',
  icon: 'h-8 w-8 p-0 justify-center rounded-[var(--df-radius-sm)]',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  active = false,
  type = 'button',
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center font-medium transition-all duration-150 select-none cursor-pointer',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent',
        'disabled:opacity-50 disabled:pointer-events-none',
        variantClasses[variant],
        sizeClasses[size],
        active && 'bg-accent-soft text-accent-text border-border-today hover:bg-accent-soft',
        className,
      )}
      {...props}
    />
  );
}
