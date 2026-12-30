// Draft persistence over any key-value storage (localStorage, AsyncStorage, a test double). Every storage call is inside
// try and catch and every store has a working default: when the storage is missing, full, blocked (private windows,
// cleared site data) or corrupt, the draft lives in memory for the session and `degraded` says so, so the UI can tell
// the person the draft will not survive a reload.
//
// Two stores share that slot:
// - createDraftStore keeps the one wizard draft under a key;
// - createKeyedDraftStore keeps device-local form drafts keyed by namespace, actor, subject and schema version, each
//   bound to the server revision it was based on. A draft is a local proposal: it is never submitted automatically and
//   never shown as saved on the server. Sensitive fields are dropped before anything is written.
// planRecovery and createDraftSession decide how a stored draft is offered and order saves and clears.
import { parseDraft, type WizardDraft } from './wizard.js';

export type DraftStorage = {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem(key: string): void | Promise<void>;
};

/** A storage, or a function that returns one (`() => window.localStorage`), so a blocked accessor degrades instead of throwing. */
export type DraftStorageSource = DraftStorage | (() => DraftStorage | undefined);

type TextSlot = {
  /** Nothing to remember: no text, and the storage has the last write. */
  empty(): boolean;
  read(): Promise<string | null>;
  write(text: string | null): Promise<void>;
};

// One key's text with the memory fallback. A local write wins over a slower storage read that started before it.
function createSlot(key: string, resolve: () => DraftStorage | undefined, fail: () => void): TextSlot {
  let memory: string | null = null;
  let localRevision = 0;
  let persistedRevision = 0;
  let pending = Promise.resolve();
  return {
    empty: () => memory === null && persistedRevision === localRevision,
    async read() {
      const revision = localRevision;
      if (persistedRevision !== revision) return memory;
      const s = resolve();
      if (s) {
        try {
          const text = await s.getItem(key);
          if (revision === localRevision) memory = text;
        } catch {
          fail();
        }
      }
      return memory;
    },
    async write(text) {
      memory = text;
      const revision = ++localRevision;
      const s = resolve();
      pending = pending
        .then(async () => {
          if (!s) return;
          if (text === null) await s.removeItem(key);
          else await s.setItem(key, text);
          persistedRevision = revision;
        })
        .catch(fail);
      await pending;
    },
  };
}

function resolver(storage: DraftStorageSource | undefined, fail: () => void): () => DraftStorage | undefined {
  return () => {
    try {
      return typeof storage === 'function' ? storage() : storage;
    } catch {
      fail();
      return undefined;
    }
  };
}

export type DraftStore = {
  load(): Promise<WizardDraft | undefined>;
  save(draft: WizardDraft): Promise<void>;
  clear(): Promise<void>;
  /** True after a storage failure. A failed write stays in memory until a later write succeeds. */
  readonly degraded: boolean;
};

// A wizard can receive a new wrapper for the same storage and key on every render.
const draftSlots = new WeakMap<DraftStore, { key: string; resolve: () => DraftStorage | undefined }>();

export function draftSlot(store?: DraftStore) {
  const slot = store && draftSlots.get(store);
  return { store, key: slot?.key, storage: slot ? slot.resolve() : store };
}

/** createDraftStore keeps one draft under `key`. A missing storage means memory only, and that is not an error. */
export function createDraftStore(key: string, storage?: DraftStorageSource): DraftStore {
  let degraded = false;
  const fail = () => {
    degraded = true;
  };
  const resolve = resolver(storage, fail);
  const slot = createSlot(key, resolve, fail);
  const store: DraftStore = {
    get degraded() {
      return degraded;
    },
    load: async () => parseDraft(await slot.read()),
    save: (draft) => slot.write(JSON.stringify(draft)),
    clear: () => slot.write(null),
  };
  draftSlots.set(store, { key, resolve });
  return store;
}

export type DraftKey = {
  /** The product area, for example "settings" or "authoring". */
  readonly namespace: string;
  /** Opaque actor scope from the host, so drafts never cross accounts. */
  readonly actor: string;
  /** The subject, for example "trip:new" or "payment:PAY-1". */
  readonly subject: string;
  /** Bump it when the field set changes; an older draft is then ignored and removed. */
  readonly schemaVersion: number;
};

export type DraftValues = Record<string, string>;

export type DraftRecord<V extends DraftValues = DraftValues> = {
  readonly version: 1;
  readonly key: DraftKey;
  readonly values: V;
  /** The server revision the edit started from, or null for a new subject. */
  readonly baseRevision: number | null;
  /** Device time of the local save; show it as such, never as a server time. */
  readonly savedAt: string;
};

export type DraftSaveOptions = { readonly baseRevision?: number | null; readonly sensitive?: ReadonlyArray<string> };

export type KeyedDraftStore = {
  /** Saves the non-empty, non-sensitive values; with nothing left it removes the draft and returns null. */
  save<V extends DraftValues>(key: DraftKey, values: V, options?: DraftSaveOptions): Promise<DraftRecord<V> | null>;
  /** Loads a draft written for exactly this key; an unreadable or foreign record is removed and null returned. */
  load<V extends DraftValues>(key: DraftKey): Promise<DraftRecord<V> | null>;
  discard(key: DraftKey): Promise<void>;
  readonly degraded: boolean;
};

export type KeyedDraftStoreOptions = {
  storage?: DraftStorageSource;
  /** The storage key prefix; default "rice.draft.v1". */
  prefix?: string;
  /** Device clock for savedAt; default the current ISO time. */
  clock?: () => string;
};

/** draftStorageKey is the storage key of a draft: the prefix, then the encoded key parts. */
export function draftStorageKey(key: DraftKey, prefix = 'rice.draft.v1'): string {
  const part = encodeURIComponent;
  return `${prefix}:${part(key.namespace)}:${part(key.actor)}:${part(key.subject)}:${key.schemaVersion}`;
}

const sameKey = (a: unknown, b: DraftKey) => {
  const k = a as Partial<DraftKey> | undefined;
  return k?.namespace === b.namespace && k.actor === b.actor && k.subject === b.subject && k.schemaVersion === b.schemaVersion;
};

/** createKeyedDraftStore keeps one draft per DraftKey over one storage, with the same memory fallback as createDraftStore. */
export function createKeyedDraftStore({ storage, prefix, clock = () => new Date().toISOString() }: KeyedDraftStoreOptions = {}): KeyedDraftStore {
  let degraded = false;
  const fail = () => {
    degraded = true;
  };
  const resolve = resolver(storage, fail);
  const slots = new Map<string, { slot: TextSlot; users: number }>();
  // A slot lives as long as somebody uses it or it holds something, not for every subject ever seen.
  const withSlot = async <T>(key: DraftKey, use: (slot: TextSlot) => Promise<T>): Promise<T> => {
    const name = draftStorageKey(key, prefix);
    const entry = slots.get(name) ?? { slot: createSlot(name, resolve, fail), users: 0 };
    slots.set(name, entry);
    entry.users++;
    try {
      return await use(entry.slot);
    } finally {
      if (--entry.users === 0 && entry.slot.empty()) slots.delete(name);
    }
  };
  return {
    get degraded() {
      return degraded;
    },
    async save(key, values, options = {}) {
      const sensitive = new Set(options.sensitive ?? []);
      const kept = Object.fromEntries(Object.entries(values).filter(([name, value]) => !sensitive.has(name) && typeof value === 'string' && value !== ''));
      if (Object.keys(kept).length === 0) {
        await withSlot(key, (slot) => slot.write(null));
        return null;
      }
      const record = { version: 1 as const, key, values: kept as typeof values, baseRevision: options.baseRevision ?? null, savedAt: clock() };
      await withSlot(key, (slot) => slot.write(JSON.stringify(record)));
      return record;
    },
    load: <V extends DraftValues>(key: DraftKey) =>
      withSlot(key, async (slot) => {
        const raw = await slot.read();
        if (raw === null) return null;
        try {
          const record = JSON.parse(raw) as DraftRecord<V>;
          const valid =
            record?.version === 1 &&
            sameKey(record.key, key) &&
            typeof record.values === 'object' &&
            record.values !== null &&
            Object.values(record.values).every((value) => typeof value === 'string');
          if (valid) return record;
        } catch {
          // An unreadable draft is removed rather than partly applied.
        }
        await slot.write(null);
        return null;
      }),
    discard: (key) => withSlot(key, (slot) => slot.write(null)),
  };
}

export type RecoveryPlan =
  | { readonly kind: 'none' }
  | { readonly kind: 'offer'; readonly fields: ReadonlyArray<string> }
  | { readonly kind: 'conflict'; readonly fields: ReadonlyArray<string>; readonly serverRevision: number };

/**
 * planRecovery decides how a stored draft is offered. A draft equal to the current values needs no offer; a draft based
 * on an older revision than the current server record is a conflict the person reviews field by field.
 */
export function planRecovery(record: DraftRecord | null, current: { readonly values: DraftValues; readonly revision?: number | null }): RecoveryPlan {
  if (!record) return { kind: 'none' };
  const fields = Object.keys(record.values).filter((name) => record.values[name] !== (current.values[name] ?? ''));
  if (fields.length === 0) return { kind: 'none' };
  if (current.revision != null && record.baseRevision != null && current.revision > record.baseRevision) {
    return { kind: 'conflict', fields, serverRevision: current.revision };
  }
  return { kind: 'offer', fields };
}

const snapshot = (values: DraftValues) => JSON.stringify(Object.entries(values).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

export type DraftSession = {
  /** True when the values differ from the baseline (the values at start or at the last clear). */
  changed(values: DraftValues): boolean;
  save<V extends DraftValues>(values: V, options?: DraftSaveOptions): Promise<DraftRecord<V> | null>;
  /** The server accepted the work: the values become the baseline and the stored draft is removed. */
  clear(values: DraftValues): Promise<void>;
  discard(): Promise<void>;
};

/**
 * createDraftSession orders the saves and clears of one mounted subject: operations run one after another, a save that
 * was scheduled before a clear or a discard is dropped, and a failed storage call reaches its caller without blocking
 * the next operation.
 */
export function createDraftSession(store: KeyedDraftStore, key: DraftKey, initial: DraftValues): DraftSession {
  return createRecoverySession(store, key, initial).session;
}

// An acceptance during conflict review changes the baseline without discarding the undecided draft.
export function createRecoverySession(store: KeyedDraftStore, key: DraftKey, initial: DraftValues) {
  let baseline = snapshot(initial);
  let generation = 0;
  let writes: Promise<void> = Promise.resolve();
  const enqueue = <T>(operation: () => Promise<T>): Promise<T> => {
    const result = writes.then(operation);
    writes = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  };
  const changed = (values: DraftValues) => snapshot(values) !== baseline;
  const accept = (values: DraftValues) => {
    generation += 1;
    baseline = snapshot(values);
  };
  const session: DraftSession = {
    changed,
    save(values, options) {
      if (!changed(values)) return Promise.resolve(null);
      const scheduled = generation;
      return enqueue(() => (scheduled === generation ? store.save(key, values, options) : Promise.resolve(null)));
    },
    clear(values) {
      accept(values);
      return enqueue(() => store.discard(key));
    },
    discard() {
      generation += 1;
      return enqueue(() => store.discard(key));
    },
  };
  return { session, accept };
}
