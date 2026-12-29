import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, test } from 'vitest';

import { createDraftSession, createKeyedDraftStore, type DraftKey, type DraftStorage, draftStorageKey, planRecovery } from './draftStore';
import { useDraftRecovery } from './useDraftRecovery';

const key: DraftKey = { namespace: 'settings', actor: 'user-1', subject: 'trip:new', schemaVersion: 1 };

function memory(): DraftStorage & { entries: Map<string, string> } {
  const entries = new Map<string, string>();
  return {
    entries,
    getItem: async (k) => entries.get(k) ?? null,
    setItem: async (k, v) => void entries.set(k, v),
    removeItem: async (k) => void entries.delete(k),
  };
}

describe('createKeyedDraftStore', () => {
  test('a settled store sees another store save and discard', async () => {
    const storage = memory();
    const first = createKeyedDraftStore({ storage });
    const second = createKeyedDraftStore({ storage });
    await first.save(key, { note: 'first' });
    await second.save(key, { note: 'second' });
    expect((await first.load(key))?.values.note).toBe('second');
    await second.discard(key);
    expect(await first.load(key)).toBeNull();
  });

  test('sensitive and empty fields are never written; a foreign key reads nothing', async () => {
    const storage = memory();
    const store = createKeyedDraftStore({ storage, clock: () => '2026-10-10T12:00:00.000Z' });
    await store.save(key, { departure: '2026-10-12', password: 'secret', empty: '' }, { sensitive: ['password'], baseRevision: 3 });
    const raw = storage.entries.get(draftStorageKey(key)) ?? '';
    expect(raw).not.toContain('secret');
    const record = await store.load(key);
    expect(record?.values).toEqual({ departure: '2026-10-12' });
    expect(record?.baseRevision).toBe(3);
    expect(record?.savedAt).toBe('2026-10-10T12:00:00.000Z');
    expect(await store.load({ ...key, actor: 'user-2' })).toBeNull();
    expect(await store.save(key, { departure: '' })).toBeNull();
    expect(storage.entries.size).toBe(0);
    expect(store.degraded).toBe(false);
  });

  test('a corrupt or foreign stored record is removed, not partly applied', async () => {
    const storage = memory();
    storage.entries.set(draftStorageKey(key, 'app'), '{not json');
    storage.entries.set(draftStorageKey({ ...key, subject: 'b' }, 'app'), JSON.stringify({ version: 1, key, values: { a: 'x' } }));
    const store = createKeyedDraftStore({ storage, prefix: 'app' });
    expect(await store.load(key)).toBeNull();
    expect(await store.load({ ...key, subject: 'b' })).toBeNull();
    expect(storage.entries.size).toBe(0);
  });

  test('a blocked or failing storage keeps the draft in memory and says so', async () => {
    const store = createKeyedDraftStore({
      storage: () => {
        throw new Error('blocked');
      },
    });
    await store.save(key, { note: 'kept' });
    expect((await store.load(key))?.values.note).toBe('kept');
    expect(store.degraded).toBe(true);
    const failing = createKeyedDraftStore({
      storage: {
        getItem: () => {
          throw new Error('denied');
        },
        setItem: () => {
          throw new Error('full');
        },
        removeItem: () => undefined,
      },
    });
    expect(await failing.load(key)).toBeNull();
    await failing.save(key, { note: 'memory' });
    expect((await failing.load(key))?.values.note).toBe('memory');
    expect(failing.degraded).toBe(true);
  });

  test('the default storage key carries the encoded parts', () => {
    expect(draftStorageKey({ namespace: 'a b', actor: 'x:y', subject: 's', schemaVersion: 2 })).toBe('rice.draft.v1:a%20b:x%3Ay:s:2');
  });
});

describe('planRecovery', () => {
  const record = { version: 1 as const, key, values: { note: 'hello' }, baseRevision: 2, savedAt: 'x' };
  test('an identical draft needs no offer and an older base revision is a conflict', () => {
    expect(planRecovery(null, { values: {} })).toEqual({ kind: 'none' });
    expect(planRecovery(record, { values: { note: 'hello' } })).toEqual({ kind: 'none' });
    expect(planRecovery(record, { values: {}, revision: 2 })).toEqual({ kind: 'offer', fields: ['note'] });
    expect(planRecovery(record, { values: {}, revision: 5 })).toEqual({ kind: 'conflict', fields: ['note'], serverRevision: 5 });
  });
});

describe('createDraftSession', () => {
  test('untouched defaults are not a draft', async () => {
    const storage = memory();
    const session = createDraftSession(createKeyedDraftStore({ storage }), key, { currency: 'JOD', amount: '' });
    expect(session.changed({ currency: 'JOD', amount: '' })).toBe(false);
    expect(await session.save({ currency: 'JOD', amount: '' })).toBeNull();
    expect(storage.entries.size).toBe(0);
  });

  test('clear waits for a started write, removes it, and later edits make a new draft', async () => {
    const storage = memory();
    let finish: (() => void) | undefined;
    let begin: (() => void) | undefined;
    const started = new Promise<void>((resolve) => {
      begin = resolve;
    });
    let block = true;
    const slow: DraftStorage = {
      ...storage,
      async setItem(k, v) {
        if (block) {
          begin?.();
          await new Promise<void>((resolve) => {
            finish = resolve;
          });
        }
        await storage.setItem(k, v);
      },
    };
    const store = createKeyedDraftStore({ storage: slow });
    const session = createDraftSession(store, key, { amount: '' });
    const save = session.save({ amount: '7.250' });
    await started;
    const clear = session.clear({ amount: '7.250' });
    finish?.();
    await Promise.all([save, clear]);
    expect(await store.load(key)).toBeNull();
    expect(storage.entries.size).toBe(0);
    expect(session.changed({ amount: '7.250' })).toBe(false);
    block = false;
    await session.save({ amount: '9.250' });
    expect((await store.load(key))?.values.amount).toBe('9.250');
  });

  test('a queued stale save cannot bring back cleared work or leak into another subject', async () => {
    const store = createKeyedDraftStore({ storage: memory() });
    const session = createDraftSession(store, key, { note: '' });
    const pending = session.save({ note: 'stale' });
    const discard = session.discard();
    const otherKey = { ...key, subject: 'payment:2' };
    await createDraftSession(store, otherKey, { note: '' }).save({ note: 'new subject' });
    await Promise.all([pending, discard]);
    expect(await store.load(key)).toBeNull();
    expect((await store.load(otherKey))?.values.note).toBe('new subject');
  });
});

describe('useDraftRecovery', () => {
  type DraftProps = { values: Record<string, string>; draftKey?: DraftKey; enabled?: boolean };
  const setup = async (stored: Record<string, string> | null, options: { baseRevision?: number; currentRevision?: number } = {}) => {
    const storage = memory();
    const store = createKeyedDraftStore({ storage, clock: () => 'T' });
    if (stored) await store.save(key, stored, { baseRevision: options.baseRevision ?? 1 });
    const fresh = createKeyedDraftStore({ storage, clock: () => 'T2' });
    const applied: Record<string, string>[] = [];
    const initialProps: DraftProps = { values: { note: '', title: 'Server', pin: '' } };
    const hook = renderHook(
      ({ values, draftKey, enabled }: DraftProps) =>
        useDraftRecovery({
          store: fresh,
          draftKey: draftKey ?? key,
          enabled,
          values,
          fields: ['note', 'title', 'pin'],
          sensitive: ['pin'],
          baseRevision: options.baseRevision ?? 1,
          currentRevision: options.currentRevision ?? 1,
          apply: (v) => applied.push(v),
          fieldLabels: { note: 'Note' },
          saveDelay: 5,
        }),
      { initialProps },
    );
    return { ...hook, storage, fresh, applied };
  };

  test('accepting a submission preserves later typing on leave', async () => {
    const { result, rerender, fresh, unmount } = await setup(null);
    rerender({ values: { note: 'submitted', title: 'Server' } });
    await waitFor(() => expect(result.current.savedAt).toBe('T2'));
    const accepted = result.current.clear;
    rerender({ values: { note: 'later', title: 'Server' } });
    await act(accepted);
    unmount();
    await settle();
    expect((await fresh.load(key))?.values.note).toBe('later');
  });

  test('a late local write does not report a draft after acceptance', async () => {
    const { result, rerender, storage, fresh } = await setup(null);
    const write = storage.setItem;
    let finish: (() => void) | undefined;
    storage.setItem = async (name, value) => {
      await new Promise<void>((resolve) => {
        finish = resolve;
      });
      await write(name, value);
    };
    rerender({ values: { note: 'submitted', title: 'Server' } });
    await waitFor(() => expect(finish).toBeDefined());
    await act(async () => {
      const accepted = result.current.clear();
      finish?.();
      await accepted;
    });
    expect(await fresh.load(key)).toBeNull();
    expect(result.current.savedAt).toBeNull();
  });

  test('leaving after acceptance during review keeps both the undecided value and later typing', async () => {
    const { result, rerender, fresh, unmount } = await setup({ note: 'mine' }, { currentRevision: 2 });
    await waitFor(() => expect(result.current.plan.kind).toBe('conflict'));
    const accepted = result.current.clear;
    act(() => result.current.restore());
    rerender({ values: { note: '', title: 'later' } });
    await act(accepted);
    expect((await fresh.load(key))?.values).toEqual({ note: 'mine', title: 'later' });
    rerender({ values: { note: '', title: 'last' } });
    unmount();
    await settle();
    expect((await fresh.load(key))?.values).toEqual({ note: 'mine', title: 'last' });
  });

  test('a save accepted during review keeps the review and unrelated typing', async () => {
    const { result, rerender, fresh, applied, unmount } = await setup({ note: 'mine' }, { currentRevision: 2 });
    await waitFor(() => expect(result.current.plan.kind).toBe('conflict'));
    const accepted = result.current.clear;
    act(() => result.current.restore());
    rerender({ values: { note: '', title: 'later' } });
    await act(accepted);
    expect(result.current.review?.items[0]?.field).toBe('note');
    act(() => result.current.resolve('note', 'mine'));
    expect(applied).toEqual([{ note: 'mine', title: 'later' }]);
    rerender({ values: applied[0] });
    unmount();
    await settle();
    expect((await fresh.load(key))?.values).toEqual({ note: 'mine', title: 'later' });
  });

  test('a resolved conflict keeps unrelated typing when an earlier save finishes', async () => {
    const { result, rerender, fresh, applied, unmount } = await setup({ note: 'mine' }, { currentRevision: 2 });
    await waitFor(() => expect(result.current.plan.kind).toBe('conflict'));
    const accepted = result.current.clear;
    act(() => result.current.restore());
    rerender({ values: { note: '', title: 'later' } });
    act(() => result.current.resolve('note', 'mine'));
    expect(applied).toEqual([{ note: 'mine', title: 'later' }]);
    rerender({ values: applied[0] });
    await act(accepted);
    unmount();
    await settle();
    expect((await fresh.load(key))?.values).toEqual({ note: 'mine', title: 'later' });
  });

  test('typing in a reviewed field reopens its choice', async () => {
    const { result, rerender, applied } = await setup({ note: 'mine', title: 'old' }, { currentRevision: 2 });
    await waitFor(() => expect(result.current.plan.kind).toBe('conflict'));
    act(() => result.current.restore());
    act(() => result.current.resolve('note', 'mine'));
    rerender({ values: { note: 'latest', title: 'Server' } });
    act(() => result.current.resolve('title', 'mine'));
    expect(applied).toEqual([]);
    expect(result.current.review?.items[0]?.current).toBe('latest');
    act(() => result.current.resolve('note', 'current'));
    expect(applied).toEqual([{ note: 'latest', title: 'old' }]);
  });

  test('offers a stored draft and applies it on restore', async () => {
    const { result, applied } = await setup({ note: 'mine', title: 'Server' });
    await waitFor(() => expect(result.current.plan).toEqual({ kind: 'offer', fields: ['note'] }));
    expect(result.current.savedAt).toBe('T');
    act(() => result.current.restore());
    expect(applied).toEqual([{ note: 'mine', title: 'Server' }]);
    expect(result.current.plan.kind).toBe('none');
  });

  test('a draft from an older revision is reviewed field by field before it applies', async () => {
    const { result, applied } = await setup({ note: 'mine', title: 'Mine too' }, { baseRevision: 1, currentRevision: 4 });
    await waitFor(() => expect(result.current.plan.kind).toBe('conflict'));
    act(() => result.current.restore());
    expect(result.current.review?.serverRevision).toBe(4);
    expect(result.current.review?.items.map((i) => [i.field, i.label, i.mine, i.current])).toEqual([
      ['note', 'Note', 'mine', ''],
      ['title', 'title', 'Mine too', 'Server'],
    ]);
    act(() => result.current.resolve('note', 'mine'));
    expect(applied).toEqual([]);
    expect(result.current.review?.items.map((i) => i.field)).toEqual(['title']);
    act(() => result.current.resolve('unknown', 'mine'));
    act(() => result.current.resolve('title', 'current'));
    expect(applied).toEqual([{ note: 'mine', title: 'Server' }]);
    expect(result.current.review).toBeNull();
  });

  test('discard drops the draft; later edits save after the debounce without the sensitive field', async () => {
    const { result, rerender, storage } = await setup({ note: 'old' });
    await waitFor(() => expect(result.current.plan.kind).toBe('offer'));
    act(() => result.current.discard());
    expect(result.current.plan.kind).toBe('none');
    rerender({ values: { note: 'typed', title: 'Server', pin: '1234' } });
    await waitFor(() => expect(result.current.savedAt).toBe('T2'));
    const raw = [...storage.entries.values()].join('');
    expect(raw).toContain('typed');
    expect(raw).not.toContain('1234');
    expect(result.current.degraded).toBe(false);
    await act(() => result.current.clear());
    expect(storage.entries.size).toBe(0);
    expect(result.current.savedAt).toBeNull();
  });

  test('no stored draft means no offer', async () => {
    const { result } = await setup(null);
    await waitFor(() => expect(result.current.plan).toEqual({ kind: 'none' }));
    act(() => result.current.restore());
    expect(result.current.review).toBeNull();
  });

  // Lets a waiting timer fire and the storage write behind it settle after the hook has left.
  const settle = () =>
    act(async () => {
      await new Promise((resolve) => {
        setTimeout(resolve, 20);
      });
    });

  test('unmounting inside the debounce writes the last edit of the old subject', async () => {
    const { result, rerender, unmount, storage, fresh } = await setup(null);
    await waitFor(() => expect(result.current.plan.kind).toBe('none'));
    rerender({ values: { note: 'typed', title: 'Server', pin: '1234' } });
    unmount();
    await waitFor(() => expect(storage.entries.size).toBe(1));
    const record = await fresh.load(key);
    expect(record?.values).toEqual({ note: 'typed', title: 'Server' });
    expect(record?.baseRevision).toBe(1);
  });

  test('a subject change inside the debounce writes the old subject under the old key', async () => {
    const other: DraftKey = { ...key, subject: 'trip:other' };
    const { result, rerender, storage, fresh } = await setup(null);
    await waitFor(() => expect(result.current.plan.kind).toBe('none'));
    rerender({ values: { note: 'typed', title: 'Server', pin: '1234' } });
    rerender({ values: { note: 'other', title: 'Server', pin: '' }, draftKey: other });
    await waitFor(() => expect(storage.entries.size).toBe(1));
    expect((await fresh.load(key))?.values.note).toBe('typed');
    expect(await fresh.load(other)).toBeNull();
  });

  test('going back to the start value removes the draft this hook stored', async () => {
    const { result, rerender, storage, fresh } = await setup(null);
    await waitFor(() => expect(result.current.plan.kind).toBe('none'));
    rerender({ values: { note: 'typed', title: 'Server', pin: '' } });
    await waitFor(() => expect(result.current.savedAt).toBe('T2'));
    expect(storage.entries.size).toBe(1);
    rerender({ values: { note: '', title: 'Server', pin: '' } });
    await waitFor(() => expect(result.current.savedAt).toBeNull());
    expect(storage.entries.size).toBe(0);
    expect(await fresh.load(key)).toBeNull();
  });

  test('after clear an unmount inside the debounce writes nothing', async () => {
    const { result, rerender, unmount, storage } = await setup(null);
    await waitFor(() => expect(result.current.plan.kind).toBe('none'));
    rerender({ values: { note: 'typed', title: 'Server', pin: '' } });
    await act(() => result.current.clear());
    unmount();
    await settle();
    expect(storage.entries.size).toBe(0);
    expect(result.current.savedAt).toBeNull();
  });

  test('an open offer survives an unmount without a decision', async () => {
    const { result, unmount, storage, fresh } = await setup({ note: 'mine', title: 'Server' });
    await waitFor(() => expect(result.current.plan.kind).toBe('offer'));
    unmount();
    await settle();
    expect(storage.entries.size).toBe(1);
    expect((await fresh.load(key))?.values).toEqual({ note: 'mine', title: 'Server' });
    expect(result.current.savedAt).toBe('T');
  });

  test('a save that waits when recovery is switched off is not written later', async () => {
    const { result, rerender, unmount, storage } = await setup(null);
    await waitFor(() => expect(result.current.plan.kind).toBe('none'));
    rerender({ values: { note: 'typed', title: 'Server', pin: '' } });
    rerender({ values: { note: 'typed', title: 'Server', pin: '' }, enabled: false });
    unmount();
    await settle();
    expect(storage.entries.size).toBe(0);
  });
});
