import type { TaskPriority } from '@/types/activity';

export interface PriorityMeta {
  id: TaskPriority;
  label: string;
  shortLabel: string;
  colorVar: string;
  bgVar: string;
  borderVar: string;
}

export const PRIORITIES: Record<TaskPriority, PriorityMeta> = {
  low: {
    id: 'low',
    label: 'Low',
    shortLabel: 'Low',
    colorVar: 'var(--df-text-muted)',
    bgVar: 'var(--df-bg-subtle)',
    borderVar: 'var(--df-border-subtle)',
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    shortLabel: 'Med',
    colorVar: 'var(--df-warning)',
    bgVar: 'var(--df-warning-soft)',
    borderVar: 'var(--df-warning-border)',
  },
  high: {
    id: 'high',
    label: 'High',
    shortLabel: 'High',
    colorVar: 'var(--df-danger)',
    bgVar: 'var(--df-danger-soft)',
    borderVar: 'var(--df-danger-border)',
  },
};

export const PRIORITY_LIST: PriorityMeta[] = [
  PRIORITIES.low,
  PRIORITIES.medium,
  PRIORITIES.high,
];
