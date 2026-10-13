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
  if (!account.trim() || account.length > 512) throw new SessionError('session-storage');
  return {
    async get() {
      const values = await secure(() => invoke<(string | null)[]>('plugin:keyring-store|get_passwords', { accounts: [account] }));
      if (!Array.isArray(values) || values.length !== 1 || !(values[0] === null || typeof values[0] === 'string')) throw new SessionError('session-storage');
      return values[0];
    },
    set: (token) => secure(() => invoke<void>('plugin:keyring-store|set_passwords', { entries: [{ account, secret: token }] })),
    clear: () => secure(() => invoke<void>('plugin:keyring-store|delete_passwords', { accounts: [account] })),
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
