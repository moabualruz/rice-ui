import { expect, test, vi } from 'vitest';

import { createExpoTokenStore, createTauriTokenStore, type TauriInvoke } from './platformStores';

test('the Tauri adapter scopes the three plugin operations to one account and clears idempotently', async () => {
  const calls: [string, Record<string, unknown> | undefined][] = [];
  let value: string | null = null;
  const invoke: TauriInvoke = async <T>(command: string, args?: Record<string, unknown>): Promise<T> => {
    calls.push([command, args]);
    if (command.endsWith('set_passwords') && args) value = (args.entries as { secret: string }[])[0].secret;
    if (command.endsWith('delete_passwords')) value = null;
    return (command.endsWith('get_passwords') ? [value] : undefined) as T;
  };
  const store = createTauriTokenStore(invoke, 'product.session');
  expect(await store.get()).toBeNull();
  await store.set('public-fixture-value');
  expect(await store.get()).toBe('public-fixture-value');
  await store.clear();
  await store.clear();
  expect(await store.get()).toBeNull();
  expect(calls[0]).toEqual(['plugin:keyring-store|get_passwords', { accounts: ['product.session'] }]);
  expect(calls[1]).toEqual(['plugin:keyring-store|set_passwords', { entries: [{ account: 'product.session', secret: 'public-fixture-value' }] }]);
  expect(calls[3]).toEqual(['plugin:keyring-store|delete_passwords', { accounts: ['product.session'] }]);
});

test('keyring errors and malformed bridge replies fail closed, never become a missing token or expose backend detail', async () => {
  const rejected: TauriInvoke = () => Promise.reject(new Error('sensitive-backend-detail'));
  const store = createTauriTokenStore(rejected, 'product.session');
  await expect(store.get()).rejects.toThrow('session-storage');
  await expect(store.set('public-fixture-value')).rejects.toThrow('session-storage');
  await expect(store.clear()).rejects.toThrow('session-storage');
  for (const value of [null, [], [1], ['one', 'two']]) {
    const invoke: TauriInvoke = async <T>() => value as T;
    await expect(createTauriTokenStore(invoke, 'product.session').get()).rejects.toThrow('session-storage');
  }
  expect(() => createTauriTokenStore(rejected, ' ')).toThrow('session-storage');
  expect(() => createTauriTokenStore(rejected, 'x'.repeat(513))).toThrow('session-storage');
});

test('the Expo adapter delegates only to secure-store and uses the same key for get/set/delete', async () => {
  const storage = {
    getItemAsync: vi.fn().mockResolvedValue('public-fixture-value'),
    setItemAsync: vi.fn().mockResolvedValue(undefined),
    deleteItemAsync: vi.fn().mockResolvedValue(undefined),
  };
  const store = createExpoTokenStore(storage, 'product.session');
  expect(await store.get()).toBe('public-fixture-value');
  await store.set('public-fixture-new');
  await store.clear();
  expect(storage.getItemAsync).toHaveBeenCalledWith('product.session');
  expect(storage.setItemAsync).toHaveBeenCalledWith('product.session', 'public-fixture-new');
  expect(storage.deleteItemAsync).toHaveBeenCalledWith('product.session');
  expect(() => createExpoTokenStore(storage, 'invalid key')).toThrow('session-storage');
  storage.getItemAsync.mockRejectedValueOnce(new Error('sensitive-backend-detail'));
  await expect(store.get()).rejects.toThrow('session-storage');
});
