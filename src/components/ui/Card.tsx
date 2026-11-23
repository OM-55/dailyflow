import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  elevated?: boolean;
  muted?: boolean;
}

export function Card({
  elevated = false,
  muted = false,
  className,
  ...props
}: CardProps) {
  return (
    <div
      className={cn(
        'rounded-[var(--df-radius-md)] border border-border-subtle transition-colors',
        muted ? 'bg-surface-muted' : 'bg-surface',
        elevated ? 'shadow-[var(--df-shadow-sm)]' : 'shadow-[var(--df-shadow-xs)]',
        className,
      )}
      {...props}
    />
  );
}
