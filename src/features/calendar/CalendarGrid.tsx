import { useCallback, useMemo, useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  closestCorners,
  defaultDropAnimationSideEffects,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type DropAnimation,
  type KeyboardCoordinateGetter,
  KeyboardCode,
} from '@dnd-kit/core';
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { format, isSameDay, isSameMonth, parseISO } from 'date-fns';
import { FlexibleTaskItem } from '@/features/activities/ActivityCards';
import {
  computeDayStats,
  partitionDayActivities,
} from '@/features/activities/rolloverLogic';
import { cn } from '@/lib/cn';
import type {
  Activity,
  DailyNote,
  FlexibleTask,
  ISODateString,
} from '@/types/activity';
import type { Category } from '@/types/category';
import type { DayRange } from '@/types/calendar';
import { toISODate } from './dateUtils';
import { DAY_DROP_PREFIX, DayColumn } from './DayColumn';

const dropAnimation: DropAnimation = {
  sideEffects: defaultDropAnimationSideEffects({
    styles: {
      active: {
        opacity: '0.4',
      },
    },
  }),
};

/**
 * Multi-container collision detection tuned for flexible-task columns:
 * 1. Prefer pointerWithin for accurate mouse/touch targeting (including empty columns).
 * 2. Fall back to rectIntersection -> closestCorners for keyboard navigation.
 * 3. Prefer a specific flexible task hit over its parent day container when hovering a card.
 */
const calendarCollisionDetection: CollisionDetection = (args) => {
  const pointerCollisions = pointerWithin(args);
  const collisions =
    pointerCollisions.length > 0 ? pointerCollisions : rectIntersection(args);

  if (collisions.length === 0) {
    return closestCorners(args);
  }

  const taskHit = collisions.find(
    (c) => !String(c.id).startsWith(DAY_DROP_PREFIX) && c.id !== args.active.id,
  );
  if (taskHit) {
    return [taskHit];
  }

  const dayHit = collisions.find((c) => String(c.id).startsWith(DAY_DROP_PREFIX));
  if (dayHit) {
    const dayDate = String(dayHit.id).slice(DAY_DROP_PREFIX.length);
    const childTasks = args.droppableContainers.filter(
      (container) =>
        container.data.current?.type === 'flexible-task' &&
        container.data.current?.date === dayDate &&
        container.id !== args.active.id,
    );

    if (childTasks.length > 0 && pointerCollisions.length > 0) {
      const closestTask = closestCenter({
        ...args,
        droppableContainers: childTasks,
      });
      if (closestTask.length > 0) {
        return closestTask;
      }
    }
    return [dayHit];
  }

  return collisions;
};

/**
 * Keyboard coordinate getter extending sortableKeyboardCoordinates so
 * ArrowRight/ArrowLeft (desktop) and edge ArrowDown/ArrowUp (mobile)
 * can navigate directly into empty day columns as well as populated ones.
 */
const calendarKeyboardCoordinates: KeyboardCoordinateGetter = (event, args) => {
  const { currentCoordinates, context } = args;
  const { droppableRects } = context;

  // For Up/Down, try standard sortable item reordering first
  if (event.code === KeyboardCode.Down || event.code === KeyboardCode.Up) {
    const sortableNext = sortableKeyboardCoordinates(event, args);
    if (sortableNext) {
      return sortableNext;
    }
  }

  // Resolve nearest day column container in the requested arrow direction
  const dayRects = Array.from(droppableRects.entries())
    .filter(([id]) => String(id).startsWith(DAY_DROP_PREFIX))
    .map(([id, rect]) => ({ id: String(id), rect }));

  if (dayRects.length === 0) return undefined;

  const isHorizontal =
    event.code === KeyboardCode.Right || event.code === KeyboardCode.Left;
  const isVertical =
    event.code === KeyboardCode.Down || event.code === KeyboardCode.Up;
  if (!isHorizontal && !isVertical) return undefined;

  const candidates = dayRects.filter(({ rect }) => {
    const cx = rect.left + rect.width / 2;
    switch (event.code) {
      case KeyboardCode.Right:
        return rect.left > currentCoordinates.x + 8 || cx > currentCoordinates.x + 40;
      case KeyboardCode.Left:
        return rect.right < currentCoordinates.x - 8 || cx < currentCoordinates.x - 40;
      case KeyboardCode.Down:
        return rect.top > currentCoordinates.y + 8;
      case KeyboardCode.Up:
        return rect.bottom < currentCoordinates.y - 8;
      default:
        return false;
    }
  });

  if (candidates.length === 0) return undefined;

  candidates.sort((a, b) => {
    const distA = Math.hypot(
      a.rect.left + a.rect.width / 2 - currentCoordinates.x,
      a.rect.top + a.rect.height / 2 - currentCoordinates.y,
    );
    const distB = Math.hypot(
      b.rect.left + b.rect.width / 2 - currentCoordinates.x,
      b.rect.top + b.rect.height / 2 - currentCoordinates.y,
    );
    return distA - distB;
  });

  const best = candidates[0].rect;
  return {
    x: best.left + Math.min(best.width / 2, 48),
    y: best.top + Math.min(best.height / 2, 48),
  };
};

export interface CalendarGridProps {
  visibleDates: Date[];
  today: Date;
  startDate: Date;
  dayRange: DayRange;
  activities: Activity[];
  categories?: readonly Category[];
  dailyNotes: Record<ISODateString, DailyNote>;
  onSelectActivity: (activity: Activity) => void;
  onToggleComplete: (activity: Activity) => void;
  onMoveFlexibleTask: (
    taskId: string,
    targetDate: ISODateString,
    targetIndex: number,
  ) => Promise<void>;
  onAddForDate: (isoDate: ISODateString) => void;
  onOpenDailyNote: (isoDate: ISODateString) => void;
  onDragActiveChange?: (active: boolean) => void;
}

export function CalendarGrid({
  visibleDates,
  today,
  startDate,
  dayRange,
  activities,
  categories,
  dailyNotes,
  onSelectActivity,
  onToggleComplete,
  onMoveFlexibleTask,
  onAddForDate,
  onOpenDailyNote,
  onDragActiveChange,
}: CalendarGridProps) {
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [overDate, setOverDate] = useState<ISODateString | null>(null);

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: {
        distance: 6,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 180,
        tolerance: 8,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: calendarKeyboardCoordinates,
    }),
  );

  const activeTask = useMemo(() => {
    if (!activeTaskId) return null;
    return (
      activities.find(
        (item): item is FlexibleTask =>
          item.id === activeTaskId && item.kind === 'flexible',
      ) ?? null
    );
  }, [activities, activeTaskId]);

  const resolveDateForOverId = useCallback(
    (overId: string): ISODateString | null => {
      if (overId.startsWith(DAY_DROP_PREFIX)) {
        return overId.slice(DAY_DROP_PREFIX.length);
      }
      const overTask = activities.find(
        (a): a is FlexibleTask =>
          a.id === overId && a.kind === 'flexible' && a.status === 'active',
      );
      return overTask ? overTask.date : null;
    },
    [activities],
  );

  const resolveDropTarget = useCallback(
    (
      taskId: string,
      overId: string,
      activeTop: number | null,
      overRect: { top: number; height: number } | null,
    ): { targetDate: ISODateString; targetIndex: number } | null => {
      const movingTask = activities.find(
        (a): a is FlexibleTask =>
          a.id === taskId && a.kind === 'flexible' && a.status === 'active',
      );
      if (!movingTask) return null;

      if (overId.startsWith(DAY_DROP_PREFIX)) {
        const targetDate = overId.slice(DAY_DROP_PREFIX.length);
        const existingCount = activities.filter(
          (a) =>
            a.kind === 'flexible' &&
            a.status === 'active' &&
            a.date === targetDate &&
            a.id !== taskId,
        ).length;
        return { targetDate, targetIndex: existingCount };
      }

      const overTask = activities.find(
        (a): a is FlexibleTask =>
          a.id === overId && a.kind === 'flexible' && a.status === 'active',
      );
      if (!overTask) return null;

      const targetDate = overTask.date;
      const dayTasks = activities
        .filter(
          (a): a is FlexibleTask =>
            a.kind === 'flexible' && a.status === 'active' && a.date === targetDate,
        )
        .sort((a, b) => a.position - b.position);

      if (movingTask.date === targetDate) {
        const overIndex = dayTasks.findIndex((t) => t.id === overId);
        return { targetDate, targetIndex: Math.max(0, overIndex) };
      }

      // Cross-day drop onto an existing task
      const dayTasksWithoutActive = dayTasks.filter((t) => t.id !== taskId);
      const overIndex = dayTasksWithoutActive.findIndex((t) => t.id === overId);
      if (overIndex === -1) {
        return { targetDate, targetIndex: dayTasksWithoutActive.length };
      }

      const isBelowMidpoint =
        activeTop !== null &&
        overRect !== null &&
        activeTop > overRect.top + overRect.height / 2;

      return {
        targetDate,
        targetIndex: isBelowMidpoint ? overIndex + 1 : overIndex,
      };
    },
    [activities],
  );

  const handleDragStart = useCallback(
    (event: DragStartEvent) => {
      const id = String(event.active.id);
      const task = activities.find(
        (item): item is FlexibleTask =>
          item.id === id && item.kind === 'flexible' && item.status === 'active',
      );
      if (!task) return;

      setActiveTaskId(id);
      setOverDate(task.date);
      onDragActiveChange?.(true);
    },
    [activities, onDragActiveChange],
  );

  const handleDragOver = useCallback(
    (event: DragOverEvent) => {
      const { over } = event;
      if (!over) {
        setOverDate((prev) => (prev === null ? prev : null));
        return;
      }

      const nextDate = resolveDateForOverId(String(over.id));
      setOverDate((prev) => (prev === nextDate ? prev : nextDate));
    },
    [resolveDateForOverId],
  );

  const handleDragEnd = useCallback(
    (event: DragEndEvent) => {
      const { active, over } = event;
      const taskId = String(active.id);

      setActiveTaskId(null);
      setOverDate(null);
      onDragActiveChange?.(false);

      if (!over) return;

      const overId = String(over.id);
      if (overId === taskId) return;

      const activeTop = active.rect.current.translated?.top ?? null;
      const target = resolveDropTarget(taskId, overId, activeTop, over.rect);
      if (!target) return;

      const original = activities.find(
        (a): a is FlexibleTask => a.id === taskId && a.kind === 'flexible',
      );
      if (!original) return;

      const originalDayTasks = activities
        .filter(
          (a): a is FlexibleTask =>
            a.kind === 'flexible' && a.status === 'active' && a.date === original.date,
        )
        .sort((a, b) => a.position - b.position);
      const originalIndex = originalDayTasks.findIndex((t) => t.id === taskId);

      const unchanged =
        original.date === target.targetDate && originalIndex === target.targetIndex;
      if (unchanged) return;

      void onMoveFlexibleTask(taskId, target.targetDate, target.targetIndex);
    },
    [activities, onDragActiveChange, onMoveFlexibleTask, resolveDropTarget],
  );

  const handleDragCancel = useCallback(() => {
    setActiveTaskId(null);
    setOverDate(null);
    onDragActiveChange?.(false);
  }, [onDragActiveChange]);

  const announcements = useMemo<Announcements>(() => {
    const getTaskTitle = (id: string) =>
      activities.find((a) => a.id === id)?.title ?? 'task';

    const getOverDateLabel = (overId: string) => {
      const iso = resolveDateForOverId(overId);
      return iso ? format(parseISO(iso), 'EEEE, MMM d') : 'calendar';
    };

    return {
      onDragStart({ active }) {
        return `Picked up flexible task ${getTaskTitle(String(active.id))}. Use arrow keys to move, Space to drop, Escape to cancel.`;
      },
      onDragOver({ active, over }) {
        if (!over) return undefined;
        return `Moved ${getTaskTitle(String(active.id))} over ${getOverDateLabel(String(over.id))}.`;
      },
      onDragEnd({ active, over }) {
        if (!over) return `Dropped ${getTaskTitle(String(active.id))}.`;
        return `Dropped ${getTaskTitle(String(active.id))} on ${getOverDateLabel(String(over.id))}.`;
      },
      onDragCancel({ active }) {
        return `Cancelled moving ${getTaskTitle(String(active.id))}.`;
      },
    };
  }, [activities, resolveDateForOverId]);

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={calendarCollisionDetection}
      accessibility={{ announcements }}
      onDragStart={handleDragStart}
      onDragOver={handleDragOver}
      onDragEnd={handleDragEnd}
      onDragCancel={handleDragCancel}
    >
      <div
        data-testid="calendar-grid"
        data-day-range={dayRange}
        className={cn(
          'w-full flex-1',
          // Mobile & tablet: full-width vertical stack
          'flex flex-col gap-3.5 px-3 py-4 sm:px-4',
          // Desktop: dynamic multi-column grid filling 100% of remaining viewport width
          'lg:grid lg:gap-3.5 xl:gap-4 lg:p-5 lg:items-stretch',
          dayRange === 3 && 'lg:grid-cols-3',
          dayRange === 5 && 'lg:grid-cols-5',
          dayRange === 7 && 'lg:grid-cols-7',
        )}
      >
        {visibleDates.map((date, index) => {
          const iso = toISODate(date);
          const prevDate = index > 0 ? visibleDates[index - 1] : null;
          const crossesMonth = prevDate ? !isSameMonth(date, prevDate) : false;
          const partition = partitionDayActivities(activities, iso);
          const stats = computeDayStats(partition);

          return (
            <DayColumn
              key={iso}
              date={date}
              today={today}
              isAnchorStart={isSameDay(date, startDate)}
              dayRange={dayRange}
              showMonthTag={index === 0 || crossesMonth}
              scheduled={partition.scheduled}
              flexible={partition.flexible}
              categories={categories}
              stats={stats}
              dailyNote={dailyNotes[iso]}
              isDragActive={Boolean(activeTaskId)}
              isDropHighlighted={overDate === iso}
              onSelectActivity={onSelectActivity}
              onToggleComplete={onToggleComplete}
              onAddForDate={onAddForDate}
              onOpenDailyNote={onOpenDailyNote}
            />
          );
        })}
      </div>

      <DragOverlay dropAnimation={dropAnimation}>
        {activeTask ? (
          <div className="pointer-events-none w-[260px] max-w-[85vw]">
            <FlexibleTaskItem
              task={activeTask}
              categories={categories}
              compact={dayRange === 7}
              isOverlay
            />
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
