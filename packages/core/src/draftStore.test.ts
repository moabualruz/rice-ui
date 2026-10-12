import { describe, expect, test } from 'vitest';

import { createDraftStore, type DraftStorage } from './draftStore.js';
import type { WizardDraft } from './wizard.js';

const draft: WizardDraft = { version: 1, index: 2, reached: 3, values: { 'server.listen': 'a:1' } };

function memoryStorage(): DraftStorage & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const failing = (): DraftStorage => ({
  getItem: () => {
    throw new DOMException('blocked', 'SecurityError');
  },
  setItem: () => {
    throw new DOMException('full', 'QuotaExceededError');
  },
  removeItem: () => {
    throw new DOMException('blocked', 'SecurityError');
  },
});

describe('createDraftStore', () => {
  test('saves, loads and clears through the storage under the key', async () => {
    const storage = memoryStorage();
    const store = createDraftStore('wizard:review', storage);
    expect(await store.load()).toBeUndefined();
    await store.save(draft);
    expect(storage.data.has('wizard:review')).toBe(true);
    expect(await store.load()).toEqual(draft);
    await store.clear();
    expect(storage.data.size).toBe(0);
    expect(await store.load()).toBeUndefined();
    expect(store.degraded).toBe(false);
  });
  test('an async storage (AsyncStorage) works the same', async () => {
    const data = new Map<string, string>();
    const store = createDraftStore('k', { getItem: async (k) => data.get(k) ?? null, setItem: async (k, v) => void data.set(k, v), removeItem: async (k) => void data.delete(k) });
    await store.save(draft);
    expect(await store.load()).toEqual(draft);
  });
  test('a storage that throws on every call leaves a working in-memory draft and says it is degraded', async () => {
    const store = createDraftStore('k', failing());
    await expect(store.save(draft)).resolves.toBeUndefined();
    expect(await store.load()).toEqual(draft);
    expect(store.degraded).toBe(true);
    await expect(store.clear()).resolves.toBeUndefined();
    expect(await store.load()).toBeUndefined();
  });
  test('no storage at all is memory only and not an error', async () => {
    const store = createDraftStore('k');
    await store.save(draft);
    expect(await store.load()).toEqual(draft);
    expect(store.degraded).toBe(false);
  });
  test('a storage getter that throws (the accessor itself blocked) is survived', async () => {
    const store = createDraftStore('k', () => {
      throw new DOMException('blocked', 'SecurityError');
    });
    await store.save(draft);
    expect(await store.load()).toEqual(draft);
    expect(store.degraded).toBe(true);
  });
  test('a getter that returns no storage is memory only', async () => {
    const store = createDraftStore('k', () => undefined);
    await store.save(draft);
    expect(await store.load()).toEqual(draft);
  });
  test('a corrupt stored value is ignored, not thrown', async () => {
    const storage = memoryStorage();
    storage.data.set('k', '{not json');
    const store = createDraftStore('k', storage);
    expect(await store.load()).toBeUndefined();
    storage.data.set('k', JSON.stringify({ version: 9 }));
    expect(await store.load()).toBeUndefined();
  });
});
