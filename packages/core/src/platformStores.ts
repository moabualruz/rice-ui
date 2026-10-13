import { SessionError, type TokenStore } from './session.js';

export type TauriInvoke = <T>(command: string, args?: Record<string, unknown>) => Promise<T>;
export type ExpoSecureStore = {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
};

async function secure<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch {
    throw new SessionError('session-storage');
  }
}

export function createTauriTokenStore(invoke: TauriInvoke, account: string): TokenStore {
  if (!/^[A-Za-z0-9._-]{1,128}$/.test(account)) throw new SessionError('session-storage');
  return {
    async get() {
      const value = await secure(() => invoke<string | null>('session_store_get', { account }));
      if (!(value === null || typeof value === 'string')) throw new SessionError('session-storage');
      return value;
    },
    set: (token) => secure(() => invoke<void>('session_store_set', { account, token })),
    clear: () => secure(() => invoke<void>('session_store_clear', { account })),
  };
}

export function createExpoTokenStore(secureStore: ExpoSecureStore, key: string): TokenStore {
  if (!/^[A-Za-z0-9._-]+$/.test(key)) throw new SessionError('session-storage');
  return {
    get: () => secure(() => secureStore.getItemAsync(key)),
    set: (token) => secure(() => secureStore.setItemAsync(key, token)),
    clear: () => secure(() => secureStore.deleteItemAsync(key)),
  };
}
