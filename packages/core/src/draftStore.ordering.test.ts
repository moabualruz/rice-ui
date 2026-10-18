import { describe, expect, test } from 'vitest';

import { createDraftStore, type DraftStorage } from './draftStore.js';
import type { WizardDraft } from './wizard.js';

function deferred() {
  let resolve!: () => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<void>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

const draft = (name: string): WizardDraft => ({ version: 1, index: 0, reached: 0, values: { name } });
const flush = async () => {
  for (let i = 0; i < 4; i++) await Promise.resolve();
};

function memoryStorage() {
  const data = new Map<string, string>();
  const gates = { older: deferred(), newer: deferred(), clear: deferred() };
  const calls: string[] = [];
  const storage: DraftStorage = {
    getItem: (key) => data.get(key) ?? null,
    setItem: async (key, text) => {
      const name = (JSON.parse(text) as WizardDraft).values.name as 'older' | 'newer';
      calls.push(name);
      await gates[name].promise;
      data.set(key, text);
    },
    removeItem: async (key) => {
      calls.push('clear');
      await gates.clear.promise;
      data.delete(key);
    },
  };
  return { data, gates, calls, storage };
}

describe('draft mutation ordering', () => {
  test('an older save cannot finish after a newer save and replace it', async () => {
    const { storage, gates, calls } = memoryStorage();
    const store = createDraftStore('d', storage);
    const older = store.save(draft('older'));
    const newer = store.save(draft('newer'));
    gates.newer.resolve();
    await flush();
    gates.older.resolve();
    await Promise.all([older, newer]);
    expect(await store.load()).toEqual(draft('newer'));
    expect(calls).toEqual(['older', 'newer']);
    expect(store.degraded).toBe(false);
  });

  test('clear waits for a pending save so a discarded draft cannot reappear', async () => {
    const { storage, gates, data, calls } = memoryStorage();
    const store = createDraftStore('d', storage);
    const saving = store.save(draft('older'));
    const clearing = store.clear();
    gates.clear.resolve();
    await flush();
    gates.older.resolve();
    await Promise.all([saving, clearing]);
    expect(await store.load()).toBeUndefined();
    expect(data.has('d')).toBe(false);
    expect(calls).toEqual(['older', 'clear']);
    expect(store.degraded).toBe(false);
  });

  test('queued saves snapshot the supplied payload before later edits', async () => {
    const { storage, gates, data } = memoryStorage();
    const store = createDraftStore('d', storage);
    const first = store.save(draft('older'));
    const payload = draft('newer');
    const second = store.save(payload);
    payload.values.name = 'edited after save';
    gates.newer.resolve();
    gates.older.resolve();
    await Promise.all([first, second]);
    expect(JSON.parse(data.get('d') ?? '{}')).toEqual(draft('newer'));
  });

  test('a rejected write does not poison later saves or clears and degradation stays set', async () => {
    const { storage, gates, calls } = memoryStorage();
    const store = createDraftStore('d', storage);
    const failed = store.save(draft('older'));
    const recovered = store.save(draft('newer'));
    const cleared = store.clear();
    gates.newer.resolve();
    gates.clear.resolve();
    gates.older.reject(new Error('storage refused'));
    await expect(Promise.all([failed, recovered, cleared])).resolves.toEqual([undefined, undefined, undefined]);
    expect(await store.load()).toBeUndefined();
    expect(calls).toEqual(['older', 'newer', 'clear']);
    expect(store.degraded).toBe(true);
    await store.save(draft('newer'));
    expect(await store.load()).toEqual(draft('newer'));
    expect(store.degraded).toBe(true);
  });

  test('a refused clear does not prevent the next save', async () => {
    const { storage, gates } = memoryStorage();
    const store = createDraftStore('d', storage);
    const clearing = store.clear();
    const saving = store.save(draft('newer'));
    gates.clear.reject(new Error('storage refused'));
    gates.newer.resolve();
    await Promise.all([clearing, saving]);
    expect(await store.load()).toEqual(draft('newer'));
    expect(store.degraded).toBe(true);
  });

  test('separate store instances do not share a mutation queue', async () => {
    const slow = memoryStorage();
    const fast = memoryStorage();
    const pending = createDraftStore('slow', slow.storage).save(draft('older'));
    const independent = createDraftStore('fast', fast.storage);
    fast.gates.newer.resolve();
    await independent.save(draft('newer'));
    expect(await independent.load()).toEqual(draft('newer'));
    slow.gates.older.resolve();
    await pending;
  });
});
