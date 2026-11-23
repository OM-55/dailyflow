import type { HTMLAttributes } from 'react';
import { CATEGORIES } from '@/lib/categories';
import { cn } from '@/lib/cn';
import type { CategoryId } from '@/types/activity';

type BadgeTone = 'neutral' | 'accent';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  category?: CategoryId;
  showDot?: boolean;
}

export function Badge({
  tone = 'neutral',
  category,
  showDot = false,
  className,
  style,
  children,
  ...props
}: BadgeProps) {
  if (category) {
    const meta = CATEGORIES[category];
    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium leading-tight',
          className,
        )}
        style={{
          backgroundColor: meta.bgVar,
          borderColor: meta.borderVar,
          color: meta.textVar,
          ...style,
        }}
        {...props}
      >
        {showDot && (
          <span
            className="h-1.5 w-1.5 rounded-full shrink-0"
            style={{ backgroundColor: meta.dotVar }}
            aria-hidden="true"
          />
        )}
        {children ?? meta.label}
      </span>
    );
  }

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium leading-tight',
        tone === 'accent'
          ? 'bg-accent-soft border-border-today text-accent-text'
          : 'bg-subtle border-border-subtle text-ink-secondary',
        className,
      )}
      style={style}
      {...props}
    >
      {children}
    </span>
  );
}
