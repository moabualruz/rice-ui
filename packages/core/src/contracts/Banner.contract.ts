import type { ToastTone } from '../toast.js';

// The Banner contract: the one props type the web (packages/web/src/status/Banner.tsx) and native
// (packages/native/src/status/Banner.tsx) renderers both take (docs/STANDARD.md). A Banner is a structured recovery
// message drawn through Notice: the kind decides its content and actions, the tone its glyph and announcement.
//
//   - errors: a form error summary; each error has a Go to field action that hands its id to onNavigate;
//   - conflict: a revision conflict; both versions of each field stay visible and nothing is overwritten until the
//     person chooses Keep mine or Use current per field;
//   - recovery: unsent changes kept on this device; Restore applies them without submitting, Discard drops them, and a
//     conflicting draft is reviewed field by field (a conflict inside the banner) before it is applied.
//
// A plain message with no structure is a Notice, not a Banner.

export type BannerError = { id: string; label: string; message: string };
export type BannerConflictItem = { field: string; label: string; mine: string; current: string };

export type BannerLabels = {
  errorsOne: string;
  errorsMany: string;
  errorsMore: string;
  goToField: string;
  /** Include {action}, the visible label, when adding the field name. */
  goToFieldNamed: string;
  conflictGroup: string;
  conflictChanged: string;
  conflictChangedAt: string;
  conflictYours: string;
  conflictCurrent: string;
  conflictEmpty: string;
  keepMine: string;
  useCurrent: string;
  /** Include {action}, the visible label, when adding the field name. */
  keepMineFor: string;
  /** Include {action}, the visible label, when adding the field name. */
  useCurrentFor: string;
  draftUnsent: string;
  draftKept: string;
  draftConflict: string;
  draftEarlier: string;
  draftRestore: string;
  draftReview: string;
  draftDiscard: string;
  /** Include {action}, the visible label, when adding the draft subject. */
  draftDiscardFor: string;
};

export const defaultBannerLabels: BannerLabels = {
  errorsOne: '1 field needs correction',
  errorsMany: '{count} fields need correction',
  errorsMore: '{count} more are marked in the form.',
  goToField: 'Go to field',
  goToFieldNamed: '{action}: {field}',
  conflictGroup: 'Conflicting changes',
  conflictChanged: 'This record changed while you were editing.',
  conflictChangedAt: 'This record changed to revision {revision} while you were editing.',
  conflictYours: 'Yours: {value}',
  conflictCurrent: 'Current: {value}',
  conflictEmpty: '(empty)',
  keepMine: 'Keep mine',
  useCurrent: 'Use current',
  keepMineFor: '{action}: {field}',
  useCurrentFor: '{action}: {field}',
  draftUnsent: 'Unsent {subject} changes',
  draftKept: 'Unsent {subject} changes were kept on this device ({when}). They have not been submitted.',
  draftConflict: 'Unsent {subject} changes from this device ({when}) were based on an older version. The record is now at revision {revision}; review before applying.',
  draftEarlier: 'earlier',
  draftRestore: 'Restore changes',
  draftReview: 'Review my changes',
  draftDiscard: 'Discard',
  draftDiscardFor: '{action} unsent {subject} changes',
};

/** The most errors a summary lists; the rest are counted. */
export const BANNER_ERROR_LIMIT = 10;

export type BannerConflictResolution = {
  items: readonly BannerConflictItem[];
  serverRevision?: number;
  onKeepMine: (field: string) => void;
  onUseCurrent: (field: string) => void;
};

type BannerCommon = {
  /** Overrides the tone of the kind (errors: danger, conflict: warn, recovery: info). */
  tone?: ToastTone;
  labels?: Partial<BannerLabels>;
};

export type BannerProps = BannerCommon &
  (
    | {
        kind: 'errors';
        errors: readonly BannerError[];
        /** Moves focus to the field with this id (scrolling a virtual list first when needed). */
        onNavigate: (id: string) => void;
      }
    | ({ kind: 'conflict' } & BannerConflictResolution)
    | {
        kind: 'recovery';
        /** What the draft is about, in the product's words ("trip"). */
        subject: string;
        /** When the draft was saved, formatted by the caller; omitted reads "earlier". */
        savedAt?: string;
        /** Set when the record moved on since the draft was saved: restoring needs a review first. */
        serverRevision?: number;
        onRestore: () => void;
        onDiscard: () => void;
        /** The field review of a conflicting draft; while it is open the Restore button is hidden. */
        resolution?: BannerConflictResolution;
      }
  );

/** The tone a banner kind takes unless the caller overrides it. */
export const bannerTone = (props: Pick<BannerProps, 'kind' | 'tone'>): ToastTone =>
  props.tone ?? (props.kind === 'errors' ? 'danger' : props.kind === 'conflict' ? 'warn' : 'info');
