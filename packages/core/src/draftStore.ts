// Draft persistence for the wizard: a small store over any key-value storage (localStorage, AsyncStorage, a test double).
// Every storage call is inside try and catch and the store has a working default: when the storage is missing, full,
// blocked (private windows, cleared site data) or corrupt, the draft lives in memory for the session and `degraded`
// says so, so the UI can tell the user the draft will not survive a reload.
import { parseDraft, type WizardDraft } from './wizard.js';

export type DraftStorage = {
  getItem(key: string): string | null | Promise<string | null>;
  setItem(key: string, value: string): void | Promise<void>;
  removeItem(key: string): void | Promise<void>;
};

export type DraftStore = {
  load(): Promise<WizardDraft | undefined>;
  save(draft: WizardDraft): Promise<void>;
  clear(): Promise<void>;
  /** True after any storage call failed; the draft is then held in memory only. */
  readonly degraded: boolean;
};

/** createDraftStore keeps one draft under `key`. A missing storage means memory only, and that is not an error. */
export function createDraftStore(key: string, storage?: DraftStorage | (() => DraftStorage | undefined)): DraftStore {
  let memory: string | null = null;
  let localRevision = 0;
  let degraded = false;
  let pending = Promise.resolve();
  const enqueue = (write: () => void | Promise<void>): Promise<void> => {
    pending = pending.then(write).catch(() => {
      degraded = true;
    });
    return pending;
  };
  const resolve = (): DraftStorage | undefined => {
    try {
      return typeof storage === 'function' ? storage() : storage;
    } catch {
      degraded = true;
      return undefined;
    }
  };
  return {
    get degraded() {
      return degraded;
    },
    async load() {
      if (localRevision > 0) return parseDraft(memory);
      const s = resolve();
      if (s) {
        try {
          const text = await s.getItem(key);
          if (localRevision > 0) return parseDraft(memory);
          if (text !== null && text !== undefined) return parseDraft(text);
        } catch {
          degraded = true;
        }
      }
      return parseDraft(memory);
    },
    async save(draft) {
      const text = JSON.stringify(draft);
      memory = text;
      localRevision++;
      const s = resolve();
      await enqueue(() => s?.setItem(key, text));
    },
    async clear() {
      memory = null;
      localRevision++;
      const s = resolve();
      await enqueue(() => s?.removeItem(key));
    },
  };
}
