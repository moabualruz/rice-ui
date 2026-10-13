import { type NativeProbeCase, runNativeProbeCase } from './family-client-probe';

type MockEvent = { type: string; data?: string; lastEventId?: string; message?: string; xhrStatus?: number; xhrState?: number };
type MockSource = {
  options: { headers: Record<string, string>; pollingInterval: number; timeoutBeforeConnection: number; withCredentials: boolean };
  closed: boolean;
  listeners: Map<string, (mockEvent: MockEvent) => void>;
  emit(type: string, event: MockEvent): void;
};
const mockSources: MockSource[] = [];
let mockOpen: (source: MockSource) => void;
class MockEventSource {
  listeners = new Map<string, (mockEvent: MockEvent) => void>();
  closed = false;
  constructor(
    _url: string,
    public options: MockSource['options'],
  ) {
    mockSources.push(this);
    setTimeout(() => {
      if (!this.closed) mockOpen(this);
    }, 0);
  }
  addEventListener(type: string, listener: (mockEvent: MockEvent) => void) {
    this.listeners.set(type, listener);
  }
  removeAllEventListeners() {
    this.listeners.clear();
  }
  close() {
    this.closed = true;
  }
  emit(type: string, event: MockEvent) {
    this.listeners.get(type)?.(event);
  }
}
jest.mock('react-native-sse', () => ({
  __esModule: true,
  default: jest.fn((mockUrl: string, mockOptions: MockSource['options']) => new MockEventSource(mockUrl, mockOptions)),
}));

const baseUrl = 'http://127.0.0.1:8798';
const token = 'public-native-test-fixture';
const originalFetch = global.fetch;
const reply = (status: number, data?: unknown) =>
  Promise.resolve({ status, ok: status >= 200 && status < 300, json: async () => data, text: async () => JSON.stringify(data) } as Response);
const failure = (name: string) => ({
  class: name === 'stale-cursor' ? 'stale-version' : 'denied',
  code: name === 'stale-cursor' ? 'cursor-unavailable' : `session-${name}`,
  retry: { retryable: false },
  ...(name === 'stale-cursor' ? { currentVersion: '3' } : {}),
});

beforeEach(() => {
  jest.useFakeTimers();
  mockSources.length = 0;
});
afterEach(() => {
  global.fetch = originalFetch;
  jest.useRealTimers();
});

for (const name of ['replay', 'blocked', 'expired', 'revoked', 'stale-cursor', 'held-revoke'] as NativeProbeCase[]) {
  test(`${name} preserves cursor, terminal request counts and cleanup`, async () => {
    const observations: { method: string; path: string; origin: string; authorization: boolean; cookie: boolean; lastEventId: string; status: number }[] = [];
    global.fetch = jest.fn((url, options) => {
      const path = String(url).slice(baseUrl.length);
      if (path === '/probe/control') {
        if (options?.body === JSON.stringify({ state: 'revoked' }) && name === 'held-revoke') {
          setTimeout(() => mockSources[0].emit('auth-error', { type: 'auth-error', data: JSON.stringify(failure('revoked')) }), 0);
        }
        return reply(204);
      }
      if (path === '/probe/observations') return reply(200, [...observations]);
      if (path === '/probe/bearer/poll') {
        observations.push({ method: 'GET', path, origin: '', authorization: true, cookie: false, lastEventId: '1', status: 200 });
        return reply(200, { items: ['2', '3'].map((id) => ({ id, data: { schema: 'receipt/v1' } })), lastEventId: '3' });
      }
      throw new Error('unexpected-test-request');
    });
    mockOpen = (source) => {
      const status = name === 'blocked' ? 503 : name === 'expired' ? 401 : name === 'revoked' ? 403 : name === 'stale-cursor' ? 409 : 200;
      expect(source.options.pollingInterval).toBe(0);
      expect(source.options.timeoutBeforeConnection).toBe(0);
      expect(source.options.withCredentials).toBe(false);
      expect(source.options.headers.Authorization === `Bearer ${token}`).toBe(true);
      observations.push({
        method: 'GET',
        path: '/probe/bearer/events',
        origin: '',
        authorization: true,
        cookie: false,
        lastEventId: source.options.headers['Last-Event-ID'] ?? '',
        status,
      });
      if (status !== 200) {
        source.emit('error', { type: 'error', xhrStatus: status, xhrState: 3, message: '{' });
        source.emit('error', {
          type: 'error',
          xhrStatus: status,
          xhrState: 4,
          message: JSON.stringify(name === 'blocked' ? { class: 'unavailable-backend', code: 'stream-blocked', retry: { retryable: true } } : failure(name)),
        });
      } else {
        source.emit('open', { type: 'open' });
        const ids = name === 'held-revoke' ? ['3'] : mockSources.length === 1 ? ['1'] : ['2', '3'];
        for (const id of ids) source.emit('receipt', { type: 'receipt', lastEventId: id, data: JSON.stringify({ schema: 'receipt/v1' }) });
      }
    };
    const promise = runNativeProbeCase(baseUrl, token, name);
    await jest.advanceTimersByTimeAsync(1000);
    const result = await promise;
    expect(result.cleaned).toBe(true);
    expect(result.retries).toBe(0);
    expect(result.observations.length).toBe(name === 'replay' || name === 'blocked' ? 2 : 1);
    expect(JSON.stringify(result).includes(token)).toBe(false);
    expect(mockSources.every((source) => source.closed && source.listeners.size === 0)).toBe(true);
    expect(jest.getTimerCount()).toBe(0);
  });
}

test('unmount cancellation removes listeners and pending reconnect then restores fixture', async () => {
  global.fetch = jest.fn((url) => reply(String(url).endsWith('/probe/control') ? 204 : 200, []));
  mockOpen = () => undefined;
  const controller = new AbortController();
  const promise = runNativeProbeCase(baseUrl, token, 'replay', controller.signal);
  const rejection = expect(promise).rejects.toThrow('probe-case-aborted');
  await jest.advanceTimersByTimeAsync(0);
  controller.abort();
  await rejection;
  expect(mockSources.every((source) => source.closed && source.listeners.size === 0)).toBe(true);
  expect(jest.getTimerCount()).toBe(0);
});
