import type { HTMLAttributes } from 'react';
import { getColorPalette, resolveCategoryDisplay } from '@/lib/categories';
import { cn } from '@/lib/cn';
import type { CategoryId } from '@/types/activity';
import type { Category, CategoryColorToken } from '@/types/category';

type BadgeTone = 'neutral' | 'accent';

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  category?: CategoryId;
  categoryColor?: CategoryColorToken;
  categories?: readonly Category[];
  showDot?: boolean;
}

export function Badge({
  tone = 'neutral',
  category,
  categoryColor,
  categories,
  showDot = false,
  className,
  style,
  children,
  ...props
}: BadgeProps) {
  if (category || categoryColor) {
    const resolved = category
      ? resolveCategoryDisplay(category, categories)
      : null;
    const palette = categoryColor
      ? getColorPalette(categoryColor)
      : resolved
        ? getColorPalette(resolved.colorToken)
        : getColorPalette('other');

    return (
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium leading-tight',
          className,
        )}
        style={{
          backgroundColor: palette.bgVar,
          borderColor: palette.borderVar,
          color: palette.textVar,
          ...style,
        }}
        {...props}
      >
        {showDot && (
          <span
            className="h-1.5 w-1.5 rounded-full shrink-0"
            style={{ backgroundColor: palette.dotVar }}
            aria-hidden="true"
          />
        )}
        {children ?? resolved?.label ?? palette.name}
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
