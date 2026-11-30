import type { ControlStatus, ControlStatusLabels } from '../controlStatus.js';

// The TaskCard contract: the one props type the web (packages/web/src/status/TaskCard.tsx) and native
// (packages/native/src/status/TaskCard.tsx) renderers both take (docs/STANDARD.md). A task card names a piece of work,
// says its status as text and a tone glyph (InlineStatus), who owns it and when it is due, and offers its actions.
// An action is disabled with its reason in words when the person lacks the permission or when the status blocks a
// second submit (pending, unknown, offline); inspect actions stay available. The server checks authority again.

export type TaskActionPermission = { kind: 'allowed' } | { kind: 'denied'; reason?: string };

export type TaskAction = {
  id: string;
  label: string;
  onPress: () => void;
  /** Default allowed. Comes from the caller's current projection. */
  permission?: TaskActionPermission;
  /** Inspect actions only read, so a blocking status leaves them enabled. Default mutate. */
  intent?: 'inspect' | 'mutate';
  primary?: boolean;
};

export type TaskCardLabels = { actions: string; owner: string; due: string; noPermission: string };
export const defaultTaskCardLabels: TaskCardLabels = {
  actions: 'Task actions',
  owner: 'Owner: {owner}',
  due: 'Due: {deadline}',
  noPermission: 'You do not have permission for this action.',
};

export type TaskCardProps = {
  title: string;
  /** The record the task is about, formatted by the caller ("Trip TR-1042"). */
  reference?: string;
  status: ControlStatus;
  owner?: string;
  /** The deadline formatted by the caller; time zone and locale decisions stay with the product. */
  deadline?: string;
  /** The recommended next step, shown first and as the primary action. */
  nextAction?: TaskAction;
  actions?: readonly TaskAction[];
  /** Default comfortable. */
  density?: 'comfortable' | 'compact';
  labels?: Partial<TaskCardLabels>;
  statusLabels?: Partial<ControlStatusLabels>;
};
