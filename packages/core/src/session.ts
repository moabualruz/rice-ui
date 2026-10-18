export type TokenStore = {
  get(): string | null | Promise<string | null>;
  set(token: string): void | Promise<void>;
  clear(): void | Promise<void>;
};

export type SessionState = 'anonymous' | 'authenticated' | 'expired' | 'revoked' | 'denied';
export type SessionFailure = { status: number; body: unknown; message?: string };
export type SessionSnapshot = { state: SessionState; revision: number; epoch: number; failure?: SessionFailure };
export type SessionOptions = {
  store: TokenStore;
  refresh?: () => string | null | Promise<string | null>;
  onStateChange?: (snapshot: SessionSnapshot) => void;
  cookie?: { origin: string; csrf: () => string | null | Promise<string | null>; header?: string };
};
export type Session = {
  getSnapshot(): SessionSnapshot;
  subscribe(listener: () => void): () => void;
  getToken(): Promise<string | null>;
  authenticate(token?: string): Promise<void>;
  invalidate(state: 'expired' | 'revoked' | 'denied' | 'anonymous', failure?: SessionFailure): Promise<void>;
  recordFailure(failure: SessionFailure, revision: number, state?: 'expired' | 'revoked' | 'denied'): void;
  refresh(): Promise<boolean>;
  authorize(request: Request): Promise<void>;
  readonly credentials: RequestCredentials | undefined;
};

export class SessionError extends Error {
  constructor(readonly code: 'session-inactive' | 'session-storage' | 'session-origin' | 'session-csrf') {
    super(code);
    this.name = 'SessionError';
  }
}

export const sessionBlocked = (session: Session | undefined): boolean => {
  const state = session?.getSnapshot().state;
  return state === 'expired' || state === 'revoked' || state === 'denied';
};

export function createMemoryTokenStore(): TokenStore {
  let value: string | null = null;
  return {
    get: () => value,
    set: (token) => {
      value = token;
    },
    clear: () => {
      value = null;
    },
  };
}

export function createSession(options: SessionOptions): Session {
  let snapshot: SessionSnapshot = { state: 'anonymous', revision: 0, epoch: 0 };
  let credentialEligible = true;
  const listeners = new Set<() => void>();
  let queue: Promise<unknown> = Promise.resolve();
  let refreshing: Promise<boolean> | undefined;
  const cookieOrigin = options.cookie ? new URL(options.cookie.origin).origin : undefined;
  const publish = (state: SessionState, failure?: SessionFailure, refreshed = false) => {
    snapshot = { state, revision: snapshot.revision + 1, epoch: snapshot.epoch + (refreshed ? 0 : 1), ...(failure ? { failure } : {}) };
    for (const listener of listeners) listener();
    options.onStateChange?.(snapshot);
  };
  // Storage writes are ordered even when a refresh races a revocation. No token is exposed in errors.
  const storage = <T>(operation: () => T | Promise<T>): Promise<T> => {
    const result = queue.then(operation).catch(() => {
      throw new SessionError('session-storage');
    });
    queue = result.catch(() => undefined);
    return result;
  };
  const session: Session = {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    credentials: options.cookie ? 'same-origin' : undefined,
    async getToken() {
      if (!credentialEligible || sessionBlocked(session) || options.cookie) return null;
      const revision = snapshot.revision;
      const token = await storage(() => options.store.get());
      return credentialEligible && revision === snapshot.revision && !sessionBlocked(session) ? token : null;
    },
    async authenticate(token) {
      if (!options.cookie && !token) throw new SessionError('session-inactive');
      const revision = snapshot.revision;
      if (token) await storage(() => options.store.set(token));
      if (revision !== snapshot.revision) return;
      credentialEligible = true;
      publish('authenticated');
    },
    async invalidate(state, failure) {
      credentialEligible = false;
      publish(state, failure);
      await storage(() => options.store.clear());
    },
    recordFailure(failure, revision, state) {
      if (snapshot.revision !== revision || !sessionBlocked(session)) return;
      snapshot = { ...snapshot, state: state ?? snapshot.state, failure };
      for (const listener of listeners) listener();
      options.onStateChange?.(snapshot);
    },
    refresh() {
      if (snapshot.state !== 'authenticated') return Promise.resolve(false);
      if (refreshing) return refreshing;
      if (!options.refresh) return Promise.resolve(false);
      const revision = snapshot.revision;
      refreshing = (async () => {
        try {
          const token = await options.refresh?.();
          if (!token || revision !== snapshot.revision) return false;
          await storage(() => options.store.set(token));
          if (revision !== snapshot.revision) return false;
          publish('authenticated', undefined, true);
          return true;
        } catch {
          return false;
        }
      })().finally(() => {
        refreshing = undefined;
      });
      return refreshing;
    },
    async authorize(request) {
      if (sessionBlocked(session)) throw new SessionError('session-inactive');
      request.headers.delete('Authorization');
      if (options.cookie) {
        if (new URL(request.url).origin !== cookieOrigin) throw new SessionError('session-origin');
        if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
          const csrf = await options.cookie.csrf();
          if (!csrf) throw new SessionError('session-csrf');
          request.headers.set(options.cookie.header ?? 'X-CSRF-Token', csrf);
        }
      } else {
        const token = await session.getToken();
        if (token) request.headers.set('Authorization', `Bearer ${token}`);
      }
      if (sessionBlocked(session)) throw new SessionError('session-inactive');
    },
  };
  return session;
}

export function createWebSession(options: {
  origin?: string;
  csrf: () => string | null | Promise<string | null>;
  header?: string;
  onStateChange?: SessionOptions['onStateChange'];
}): Session {
  return createSession({
    store: createMemoryTokenStore(),
    onStateChange: options.onStateChange,
    cookie: { origin: options.origin ?? globalThis.location.origin, csrf: options.csrf, header: options.header },
  });
}
