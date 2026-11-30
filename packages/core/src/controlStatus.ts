import { formatMessage } from './messageFormat.js';
import type { StatusTone } from './status.js';

// The command outcome vocabulary of a control or form (InlineStatus, TaskCard): what happened to the last thing the
// person asked for, separate from paint. It complements the source freshness vocabulary of status.ts (how old a
// reading is) and uses the same tone names. Headless: no DOM, no React, no Intl; words come resolved from the
// renderer (useLabels('controlStatus', labels)), times come formatted by the caller.
//
//   - errors and conflicts interrupt (assertive), progress is polite, idle and standing states are silent;
//   - a pending or unknown outcome blocks a second submit of the same change, so a person never sends it twice;
//   - read only and denied stop editing; a busy state does not.

export type ConflictReason = 'stale-revision' | 'idempotency-mismatch' | 'state-transition';
export type DeniedReason = 'session-required' | 'forbidden' | 'not-found' | 'throttled';

export type ControlStatus =
  | { readonly kind: 'idle' }
  | { readonly kind: 'dirty' }
  | { readonly kind: 'saving' }
  | { readonly kind: 'invalid'; readonly count: number }
  | { readonly kind: 'pending'; readonly reference: string }
  | { readonly kind: 'completed' }
  | { readonly kind: 'conflict'; readonly reason: ConflictReason; readonly serverRevision?: number }
  | { readonly kind: 'denied'; readonly reason: DeniedReason }
  | { readonly kind: 'unknown'; readonly reference: string }
  | { readonly kind: 'failed'; readonly retryable: boolean }
  | { readonly kind: 'readonly'; readonly reason: string }
  /** `observedAt` is the caller formatted time of the last confirmed reading. */
  | { readonly kind: 'stale'; readonly observedAt: string }
  | { readonly kind: 'offline' };

export type ControlStatusKind = ControlStatus['kind'];

/** The words of the vocabulary; `{name}` placeholders are filled by presentControlStatus. */
export type ControlStatusLabels = {
  dirty: string;
  saving: string;
  invalidOne: string;
  invalidMany: string;
  pending: string;
  reference: string;
  completed: string;
  conflictStale: string;
  conflictReused: string;
  conflictMoved: string;
  conflictRevision: string;
  conflictReview: string;
  denied: string;
  deniedSession: string;
  deniedForbidden: string;
  deniedNotFound: string;
  deniedThrottled: string;
  unknown: string;
  unknownDetail: string;
  failed: string;
  failedRetry: string;
  failedSupport: string;
  readonly: string;
  stale: string;
  staleDetail: string;
  offline: string;
  offlineDetail: string;
};

export const defaultControlStatusLabels: ControlStatusLabels = {
  dirty: 'Unsaved changes',
  saving: 'Saving',
  invalidOne: '1 field needs correction',
  invalidMany: '{count} fields need correction',
  pending: 'Submitted, waiting for confirmation',
  reference: 'Reference {reference}',
  completed: 'Confirmed',
  conflictStale: 'Changed by someone else',
  conflictReused: 'Request reference was reused with different details',
  conflictMoved: 'This record moved to another state',
  conflictRevision: 'Current revision {revision}. Review both versions before saving.',
  conflictReview: 'Review the current record before saving.',
  denied: 'Not permitted',
  deniedSession: 'Sign in again to continue. Your draft is kept on this device.',
  deniedForbidden: 'You do not have permission for this action.',
  deniedNotFound: 'This record is not available to you.',
  deniedThrottled: 'Too many requests. Wait before trying again.',
  unknown: 'Result not confirmed yet',
  unknownDetail: 'Reference {reference}. Check the result before trying again.',
  failed: 'Could not complete',
  failedRetry: 'Check the result, then retry with the same request.',
  failedSupport: 'Contact support with this request.',
  readonly: 'Read only',
  stale: 'May be out of date',
  staleDetail: 'Last updated {at}',
  offline: 'Offline',
  offlineDetail: 'Changes stay on this device until you reconnect.',
};

/** The tones a command outcome can take: a subset of the shared StatusTone set. */
export type ControlStatusTone = Extract<StatusTone, 'neutral' | 'info' | 'warn' | 'danger' | 'success' | 'stale' | 'unknown'>;

export type ControlStatusPresentation = {
  tone: ControlStatusTone;
  /** Empty for idle: nothing is rendered. */
  label: string;
  detail?: string;
  /** Live region politeness: null means the text is not announced. */
  announce: 'polite' | 'assertive' | null;
  /** True when a new submit of the same change must not be offered. */
  blocksSubmit: boolean;
  /** True when editing must stop (read only or denied); distinct from a busy state. */
  blocksEditing: boolean;
};

const deniedDetail: Record<DeniedReason, keyof ControlStatusLabels> = {
  'session-required': 'deniedSession',
  forbidden: 'deniedForbidden',
  'not-found': 'deniedNotFound',
  throttled: 'deniedThrottled',
};

const conflictLabel: Record<ConflictReason, keyof ControlStatusLabels> = {
  'stale-revision': 'conflictStale',
  'idempotency-mismatch': 'conflictReused',
  'state-transition': 'conflictMoved',
};

/** presentControlStatus maps an outcome to its tone, words, announcement and blocking rules. */
export function presentControlStatus(status: ControlStatus, labels: ControlStatusLabels = defaultControlStatusLabels): ControlStatusPresentation {
  const l = labels;
  switch (status.kind) {
    case 'idle':
      return { tone: 'neutral', label: '', announce: null, blocksSubmit: false, blocksEditing: false };
    case 'dirty':
      return { tone: 'info', label: l.dirty, announce: null, blocksSubmit: false, blocksEditing: false };
    case 'saving':
      return { tone: 'info', label: l.saving, announce: 'polite', blocksSubmit: true, blocksEditing: false };
    case 'invalid':
      return {
        tone: 'danger',
        label: status.count === 1 ? l.invalidOne : formatMessage(l.invalidMany, { count: status.count }),
        announce: 'assertive',
        blocksSubmit: false,
        blocksEditing: false,
      };
    case 'pending':
      return { tone: 'info', label: l.pending, detail: formatMessage(l.reference, { reference: status.reference }), announce: 'polite', blocksSubmit: true, blocksEditing: true };
    case 'completed':
      return { tone: 'success', label: l.completed, announce: 'polite', blocksSubmit: false, blocksEditing: false };
    case 'conflict':
      return {
        tone: 'warn',
        label: l[conflictLabel[status.reason]],
        detail: status.serverRevision !== undefined ? formatMessage(l.conflictRevision, { revision: status.serverRevision }) : l.conflictReview,
        announce: 'assertive',
        blocksSubmit: true,
        blocksEditing: false,
      };
    case 'denied':
      return { tone: 'danger', label: l.denied, detail: l[deniedDetail[status.reason]], announce: 'assertive', blocksSubmit: true, blocksEditing: status.reason !== 'throttled' };
    case 'unknown':
      return {
        tone: 'unknown',
        label: l.unknown,
        detail: formatMessage(l.unknownDetail, { reference: status.reference }),
        announce: 'polite',
        blocksSubmit: true,
        blocksEditing: true,
      };
    case 'failed':
      return {
        tone: 'danger',
        label: l.failed,
        detail: status.retryable ? l.failedRetry : l.failedSupport,
        announce: 'assertive',
        blocksSubmit: !status.retryable,
        blocksEditing: false,
      };
    case 'readonly':
      return { tone: 'neutral', label: l.readonly, detail: status.reason, announce: null, blocksSubmit: true, blocksEditing: true };
    case 'stale':
      return { tone: 'stale', label: l.stale, detail: formatMessage(l.staleDetail, { at: status.observedAt }), announce: null, blocksSubmit: false, blocksEditing: false };
    case 'offline':
      return { tone: 'warn', label: l.offline, detail: l.offlineDetail, announce: 'polite', blocksSubmit: true, blocksEditing: false };
  }
}
