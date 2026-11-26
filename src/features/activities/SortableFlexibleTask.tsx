import type { CSSProperties } from 'react';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical } from 'lucide-react';
import { cn } from '@/lib/cn';
import type { FlexibleTask } from '@/types/activity';
import type { Category } from '@/types/category';
import { FlexibleTaskItem } from './ActivityCards';

export interface SortableFlexibleTaskProps {
  task: FlexibleTask;
  categories?: readonly Category[];
  compact?: boolean;
  onSelect: (task: FlexibleTask) => void;
  onToggleComplete: (task: FlexibleTask) => void;
}

/**
 * Sortable wrapper exclusively for Flexible Tasks.
 * - Mouse users can drag anywhere on the card (distance constraint preserves clicks).
 * - Touch users get a 44x44px visible touch-none drag handle on mobile while keeping vertical scroll smooth.
 * - Keyboard users can focus the drag handle and press Space + Arrow keys to reorder or move across days.
 */
export function SortableFlexibleTask({
  task,
  categories,
  compact = false,
  onSelect,
  onToggleComplete,
}: SortableFlexibleTaskProps) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    data: {
      type: 'flexible-task',
      task,
      date: task.date,
    },
  });

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const dragHandle = (
    <button
      ref={setActivatorNodeRef}
      type="button"
      data-testid="drag-handle"
      {...attributes}
      onKeyDown={(e) => {
        listeners?.onKeyDown?.(e);
      }}
      onClick={(e) => e.stopPropagation()}
      aria-label={`Drag to move or reorder "${task.title}"`}
      title="Drag or press Space to move"
      className={cn(
        'flex shrink-0 items-center justify-center rounded-[var(--df-radius-sm)] touch-none cursor-grab active:cursor-grabbing transition-all',
        // Touch-friendly 44x44 target and clear visibility on mobile/tablet (< lg)
        'h-11 w-11 -my-1 -mr-1.5 border border-border-subtle bg-subtle/60 text-ink-secondary opacity-100',
        // Compact, calm presentation on desktop (lg+)
        'lg:h-7 lg:w-6 lg:my-0 lg:-mr-1 lg:border-transparent lg:bg-transparent lg:text-ink-muted lg:opacity-50 lg:group-hover:opacity-100 focus-visible:opacity-100',
        'hover:bg-subtle hover:text-ink-primary focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent',
      )}
    >
      <GripVertical className="h-4 w-4 lg:h-3.5 lg:w-3.5" />
    </button>
  );

  return (
    <div
      ref={setNodeRef}
      style={style}
      onMouseDown={(e) => {
        listeners?.onMouseDown?.(e);
      }}
      onTouchStart={(e) => {
        listeners?.onTouchStart?.(e);
      }}
      className={cn('relative select-none', isDragging && 'z-10')}
    >
      <FlexibleTaskItem
        task={task}
        categories={categories}
        compact={compact}
        onSelect={onSelect}
        onToggleComplete={onToggleComplete}
        dragHandle={dragHandle}
        isDraggingPlaceholder={isDragging}
      />
    </div>
  );
}
