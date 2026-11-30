import { useMemo, useSyncExternalStore } from 'react';

// Semantic undo and redo (EditHistoryControls). Each transaction is one committed edit (a field committed on blur, or
// an explicit grouped change), never a keystroke. A new edit after an undo discards the redo branch. Keep one history
// per concern: layout or viewport changes get their own instance so scrolling never undoes a value, and changes the
// server already accepted are never recorded here. Headless: no DOM and no platform module.

export type EditChange = { readonly field: string; readonly before: string; readonly after: string };

export type EditTransaction = {
  /** What the person did, in their words ("Rename the route"); EditHistoryControls names its buttons with it. */
  readonly label: string;
  readonly changes: readonly EditChange[];
};

export type EditHistorySnapshot = {
  readonly canUndo: boolean;
  readonly canRedo: boolean;
  /** The transaction the next undo reverts, or null. */
  readonly nextUndo: EditTransaction | null;
  /** The transaction the next redo reapplies, or null. */
  readonly nextRedo: EditTransaction | null;
  readonly undoCount: number;
  readonly redoCount: number;
};

export type EditHistory = {
  /** Records a transaction; changes whose before equals after are dropped, and an empty transaction is ignored. */
  commit(transaction: EditTransaction): void;
  /** Returns the transaction to revert (apply each change's `before`), or null. */
  undo(): EditTransaction | null;
  /** Returns the transaction to reapply (apply each change's `after`), or null. */
  redo(): EditTransaction | null;
  clear(): void;
  /** The same object until the history changes. */
  getSnapshot(): EditHistorySnapshot;
  subscribe(listener: () => void): () => void;
};

export class EditHistoryError extends Error {
  readonly code = 'invalid-limit' as const;
  constructor(limit: number) {
    super(`limit must be a positive whole number of transactions (got ${String(limit)})`);
    this.name = 'EditHistoryError';
  }
}

/** createEditHistory keeps at most `limit` undo steps; the oldest falls off first. */
export function createEditHistory(limit = 100): EditHistory {
  if (!Number.isSafeInteger(limit) || limit < 1) throw new EditHistoryError(limit);
  const past: EditTransaction[] = [];
  const future: EditTransaction[] = [];
  const listeners = new Set<() => void>();
  let snapshot = snap();

  function snap(): EditHistorySnapshot {
    return {
      canUndo: past.length > 0,
      canRedo: future.length > 0,
      nextUndo: past.at(-1) ?? null,
      nextRedo: future.at(-1) ?? null,
      undoCount: past.length,
      redoCount: future.length,
    };
  }
  function changed() {
    snapshot = snap();
    for (const listener of [...listeners]) listener();
  }

  return {
    commit(transaction) {
      const changes = transaction.changes.filter((change) => change.before !== change.after);
      if (changes.length === 0) return;
      past.push({ label: transaction.label, changes });
      if (past.length > limit) past.shift();
      future.length = 0;
      changed();
    },
    undo() {
      const transaction = past.pop() ?? null;
      if (!transaction) return null;
      future.push(transaction);
      changed();
      return transaction;
    },
    redo() {
      const transaction = future.pop() ?? null;
      if (!transaction) return null;
      past.push(transaction);
      changed();
      return transaction;
    },
    clear() {
      if (past.length === 0 && future.length === 0) return;
      past.length = 0;
      future.length = 0;
      changed();
    },
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export type UseEditHistory = EditHistorySnapshot & {
  history: EditHistory;
  commit: EditHistory['commit'];
  undo: EditHistory['undo'];
  redo: EditHistory['redo'];
};

/**
 * useEditHistory renders from a history: pass one to share it, or omit it for one owned by the component (created
 * once with `limit`). The snapshot fields feed EditHistoryControls directly.
 */
export function useEditHistory(history?: EditHistory, limit?: number): UseEditHistory {
  const owned = useMemo(() => history ?? createEditHistory(limit), [history, limit]);
  const snapshot = useSyncExternalStore(owned.subscribe, owned.getSnapshot, owned.getSnapshot);
  return { ...snapshot, history: owned, commit: owned.commit, undo: owned.undo, redo: owned.redo };
}
