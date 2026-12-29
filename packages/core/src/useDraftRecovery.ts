import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  createRecoverySession,
  type DraftKey,
  type DraftRecord,
  type DraftSession,
  type DraftValues,
  draftStorageKey,
  type KeyedDraftStore,
  planRecovery,
  type RecoveryPlan,
} from './draftStore.js';

// useDraftRecovery loads a stored device draft once, offers it explicitly (restore or discard), and saves later edits
// after a short debounce. During review an acceptance preserves undecided fields alongside later typing.
// A draft based on an older server revision is applied only after every differing
// field has an explicit choice (mine or current). Headless: React state only.

export type DraftReviewItem = { readonly field: string; readonly label: string; readonly mine: string; readonly current: string };

export type DraftRecovery = {
  readonly plan: RecoveryPlan;
  /** Device time of the last local save, or null. */
  readonly savedAt: string | null;
  /** True when the storage failed and drafts live in memory only. */
  readonly degraded: boolean;
  /** Applies the draft (offer), or opens the field review (conflict). */
  readonly restore: () => void;
  readonly discard: () => void;
  readonly review: { readonly serverRevision: number; readonly items: ReadonlyArray<DraftReviewItem> } | null;
  readonly resolve: (field: string, choice: 'mine' | 'current') => void;
  /** Capture at submission and call after acceptance. Later edits remain a local draft. */
  readonly clear: () => Promise<void>;
};

export type DraftRecoveryOptions<V extends DraftValues> = {
  readonly store: KeyedDraftStore;
  readonly draftKey: DraftKey;
  readonly values: V;
  /** The persisted field names; anything else is ignored. */
  readonly fields: ReadonlyArray<string>;
  readonly sensitive?: ReadonlyArray<string>;
  readonly baseRevision?: number | null;
  readonly currentRevision?: number | null;
  readonly apply: (values: DraftValues) => void;
  readonly enabled?: boolean;
  /** Field names for the conflict review; a field without one shows its key. */
  readonly fieldLabels?: Readonly<Record<string, string>>;
  /** Debounce of the automatic save in milliseconds; default 300. */
  readonly saveDelay?: number;
};

/** A save that still waits in the debounce timer, kept so a leaving or a changed session can write it. */
type PendingSave = {
  readonly session: DraftSession;
  readonly values: DraftValues;
  readonly baseRevision: number | null;
  readonly sensitive: ReadonlyArray<string>;
};

type Review = {
  readonly owner: DraftSession;
  readonly revision: number;
  readonly access: string;
  readonly fields: ReadonlyArray<string>;
  readonly mine: DraftValues;
  readonly accepted?: DraftValues;
  readonly baseRevision: number | null;
  readonly current: DraftValues;
  readonly choices: Record<string, 'mine' | 'current'>;
};

function reviewDraft(mine: DraftValues, accepted: DraftValues, latest: DraftValues) {
  const edits = Object.fromEntries(Object.entries(latest).filter(([name, value]) => value !== accepted[name]));
  return { ...mine, ...edits };
}

const NONE: RecoveryPlan = { kind: 'none' };

export function useDraftRecovery<V extends DraftValues>({
  store,
  draftKey,
  values,
  fields,
  sensitive = [],
  baseRevision = null,
  currentRevision = null,
  apply,
  enabled = true,
  fieldLabels,
  saveDelay = 300,
}: DraftRecoveryOptions<V>): DraftRecovery {
  const keyString = draftStorageKey(draftKey);
  const [record, setRecord] = useState<DraftRecord | null>(null);
  const [decided, setDecided] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [degraded, setDegraded] = useState(false);
  const persisted = useMemo(() => [...new Set(fields.filter((name) => !sensitive.includes(name)))].sort(), [fields, sensitive]);
  const accessKey = JSON.stringify(persisted);
  const latestAccess = useRef(accessKey);
  latestAccess.current = accessKey;
  const picked = useMemo<DraftValues>(() => Object.fromEntries(persisted.map((name) => [name, values[name] ?? ''])), [persisted, values]);
  const pickedRef = useRef(picked);
  pickedRef.current = picked;
  // A new actor or subject owns its own baseline and write queue. The values at that key's first render are the current
  // server or default values, so only later edits are saved as a draft.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a session belongs to one store and key, not to the values
  const { session, accept } = useMemo(() => createRecoverySession(store, draftKey, pickedRef.current), [store, keyString]);
  const currentSession = useRef(session);
  currentSession.current = session;
  const [loadedSession, setLoadedSession] = useState<DraftSession | null>(null);
  const loaded = loadedSession === session;
  const [reviewState, setReviewState] = useState<Review | null>(null);
  const activeReview = useRef<Review | null>(null);
  activeReview.current = reviewState;
  if (reviewState?.owner === session && reviewState.access === accessKey && reviewState.fields.some((name) => reviewState.current[name] !== picked[name])) {
    const choices = Object.fromEntries(Object.entries(reviewState.choices).filter(([name]) => reviewState.current[name] === picked[name]));
    setReviewState({ ...reviewState, current: picked, choices });
  }
  const latestSave = useRef({ enabled, baseRevision });
  latestSave.current = { enabled, baseRevision };
  const draftKeyRef = useRef(draftKey);
  draftKeyRef.current = draftKey;
  // The save that still waits in the timer, so a leaving or a changed session can write it, and the session whose draft
  // this hook stored or scheduled itself: a draft another visit stored is never removed here.
  const pending = useRef<PendingSave | null>(null);
  const ownSession = useRef<DraftSession | null>(null);
  const writePending = useCallback(
    (wait: PendingSave) => {
      if (pending.current !== wait) return;
      pending.current = null;
      void wait.session.save(wait.values, { baseRevision: wait.baseRevision, sensitive: wait.sensitive }).then((saved) => {
        if (currentSession.current !== wait.session) return;
        setSavedAt(saved?.savedAt ?? null);
        setDegraded(store.degraded);
      });
    },
    [store],
  );

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    setLoadedSession(null);
    setRecord(null);
    setSavedAt(null);
    setDecided(false);
    setReviewState(null);
    activeReview.current = null;
    void store.load(draftKeyRef.current).then((stored) => {
      if (!active) return;
      setRecord(stored);
      setSavedAt(stored?.savedAt ?? null);
      setDegraded(store.degraded);
      setLoadedSession(session);
    });
    return () => {
      active = false;
    };
  }, [store, session, enabled]);

  const recoverable = useMemo(
    () => (record ? { ...record, values: Object.fromEntries(Object.entries(record.values).filter(([name]) => persisted.includes(name))) } : null),
    [record, persisted],
  );
  const plan = useMemo<RecoveryPlan>(
    () => (decided || !loaded ? NONE : planRecovery(recoverable, { values: pickedRef.current, revision: currentRevision })),
    [decided, loaded, recoverable, currentRevision],
  );
  const offerOpen = plan.kind !== 'none';
  const serialized = JSON.stringify(picked);

  // biome-ignore lint/correctness/useExhaustiveDependencies: the serialized values stand for picked
  useEffect(() => {
    if (!enabled) pending.current = null;
    if (!enabled || !loaded) return;
    let values = pickedRef.current;
    let revision = baseRevision;
    if (offerOpen) {
      const review = activeReview.current;
      if (review?.owner !== session || !review.accepted || review.access !== latestAccess.current) return;
      values = reviewDraft(review.mine, review.accepted, values);
      revision = review.baseRevision;
    } else if (!session.changed(values)) {
      // Back at the start value: a draft this hook stored or scheduled itself is removed, one another visit stored stays.
      if (ownSession.current !== session) return;
      ownSession.current = null;
      pending.current = null;
      void session.discard().then(() => {
        if (currentSession.current !== session) return;
        setSavedAt(null);
      });
      return;
    }
    const wait: PendingSave = { session, values, baseRevision: revision, sensitive };
    pending.current = wait;
    if (!offerOpen) ownSession.current = session;
    const timer = setTimeout(() => writePending(wait), saveDelay);
    return () => clearTimeout(timer);
  }, [serialized, enabled, loaded, offerOpen, session, baseRevision, saveDelay, writePending]);

  // A save that still waits in the timer is written at once when the subject changes or this hook leaves, with the
  // values, the base revision and the sensitive list it was scheduled with. A plain rerender only restarts the timer.
  useEffect(() => {
    const leaving = session;
    return () => {
      const wait = pending.current;
      if (wait && wait.session === leaving) writePending(wait);
    };
  }, [session, writePending]);

  const restore = useCallback(() => {
    if (!recoverable || currentSession.current !== session || plan.kind === 'none') return;
    if (plan.kind === 'conflict') {
      const review: Review = {
        owner: session,
        revision: plan.serverRevision,
        access: accessKey,
        fields: plan.fields,
        mine: recoverable.values,
        baseRevision: recoverable.baseRevision,
        current: { ...pickedRef.current },
        choices: {},
      };
      activeReview.current = review;
      setReviewState(review);
      return;
    }
    apply(recoverable.values);
    setDecided(true);
  }, [recoverable, apply, session, plan, accessKey]);

  const resolve = useCallback(
    (field: string, choice: 'mine' | 'current') => {
      const review = activeReview.current;
      if (!review || currentSession.current !== session || review.owner !== session || review.revision !== currentRevision || review.access !== latestAccess.current) return;
      if (!review.fields.includes(field)) return;
      const next: Review = { ...review, choices: { ...review.choices, [field]: choice } };
      activeReview.current = next;
      if (next.fields.some((name) => !next.choices[name])) {
        setReviewState(next);
        return;
      }
      const merged = { ...pickedRef.current };
      for (const name of next.fields) if (next.choices[name] === 'mine') merged[name] = next.mine[name] ?? '';
      activeReview.current = null;
      pending.current = null;
      setReviewState(null);
      void session.discard();
      setRecord(null);
      setSavedAt(null);
      apply(merged);
      setDecided(true);
    },
    [session, currentRevision, apply],
  );

  const discard = useCallback(() => {
    pending.current = null;
    void session.discard();
    setRecord(null);
    setSavedAt(null);
    setDecided(true);
    activeReview.current = null;
    setReviewState(null);
  }, [session]);

  const clear = useCallback(async () => {
    if (currentSession.current !== session || !latestSave.current.enabled) return;
    accept(picked);
    const latest = pickedRef.current;
    const changed = session.changed(latest);
    const review = activeReview.current;
    if (review?.owner === session && review.access === latestAccess.current) {
      pending.current = null;
      activeReview.current = { ...review, accepted: picked };
      setReviewState(activeReview.current);
      if (changed) await session.save(reviewDraft(review.mine, picked, latest), { baseRevision: review.baseRevision });
      return;
    }
    pending.current = null;
    ownSession.current = changed ? session : null;
    setRecord(null);
    setSavedAt(null);
    setDecided(true);
    // Replace the draft directly when it contains work outside the accepted snapshot.
    const saved = changed ? await session.save(latest, { baseRevision: latestSave.current.baseRevision }) : await session.discard();
    if (currentSession.current !== session) return;
    setSavedAt(saved ? saved.savedAt : null);
    setDegraded(store.degraded);
  }, [session, accept, picked, store]);

  const review =
    reviewState?.owner === session && reviewState.revision === currentRevision && reviewState.access === accessKey
      ? {
          serverRevision: reviewState.revision,
          items: reviewState.fields
            .filter((field) => !reviewState.choices[field])
            .map((field) => ({ field, label: fieldLabels?.[field] ?? field, mine: reviewState.mine[field] ?? '', current: reviewState.current[field] ?? '' })),
        }
      : null;

  return { plan, savedAt, degraded, restore, discard, clear, review, resolve };
}
