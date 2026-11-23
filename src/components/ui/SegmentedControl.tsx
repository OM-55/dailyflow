import { cn } from '@/lib/cn';

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: string;
  shortLabel?: string;
}

export interface SegmentedControlProps<T extends string | number> {
  options: readonly SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  className?: string;
  fullWidth?: boolean;
}

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  ariaLabel,
  className,
  fullWidth = false,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={cn(
        'inline-flex items-center rounded-[var(--df-radius-sm)] border border-border-subtle bg-subtle p-0.5 gap-0.5 shadow-[inset_0_1px_2px_rgba(0,0,0,0.04)]',
        fullWidth && 'w-full',
        className,
      )}
    >
      {options.map((option) => {
        const isActive = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={isActive}
            onClick={() => onChange(option.value)}
            className={cn(
              'h-7 px-3 text-xs font-medium rounded-[6px] transition-all duration-150 cursor-pointer select-none whitespace-nowrap',
              'focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent',
              fullWidth && 'flex-1 text-center',
              isActive
                ? 'bg-surface text-accent-text font-semibold border border-border-today/70 shadow-[var(--df-shadow-xs)]'
                : 'border border-transparent text-ink-secondary hover:text-ink-primary hover:bg-surface/50',
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
