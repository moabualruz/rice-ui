import EventSource from 'react-native-sse';

type Failure = {
  class: string;
  code: string;
  retry: { retryable: boolean };
  currentVersion?: string;
};
type Observation = {
  method: string;
  path: string;
  origin: string;
  authorization: boolean;
  cookie: boolean;
  lastEventId: string;
  status: number;
};
export type NativeProbeCase = 'replay' | 'blocked' | 'expired' | 'revoked' | 'stale-cursor' | 'held-revoke';
export type NativeProbeResult = {
  name: NativeProbeCase;
  ids: string[];
  opens: number;
  retries: number;
  status: number;
  transport: 'sse' | 'poll';
  error: Failure | null;
  observations: Observation[];
  cleaned: boolean;
};
const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const parseFailure = (value: string): Failure => {
  const body = JSON.parse(value) as Failure;
  if (
    !['denied', 'stale-version', 'unavailable-backend'].includes(body.class) ||
    !['session-expired', 'session-revoked', 'cursor-unavailable', 'stream-blocked', 'stream-capacity', 'stream-unsupported'].includes(body.code) ||
    typeof body.retry?.retryable !== 'boolean' ||
    (body.currentVersion !== undefined && body.currentVersion !== '3')
  )
    throw new Error('probe-error-contract');
  return {
    class: body.class,
    code: body.code,
    retry: { retryable: body.retry.retryable },
    ...(body.currentVersion ? { currentVersion: body.currentVersion } : {}),
  };
};

export async function probeFetch(url: string, options: RequestInit = {}, signal?: AbortSignal): Promise<Response> {
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal?.addEventListener('abort', abort);
  if (signal?.aborted) controller.abort();
  const timer = setTimeout(abort, 3000);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}

export async function runNativeProbeCase(baseUrl: string, token: string, name: NativeProbeCase, signal?: AbortSignal): Promise<NativeProbeResult> {
  const auth = { Authorization: `Bearer ${token}` };
  const control = async (state: string, requestSignal?: AbortSignal) => {
    const response = await probeFetch(
      `${baseUrl}/probe/control`,
      {
        method: 'POST',
        headers: { ...auth, 'Content-Type': 'application/json' },
        body: JSON.stringify({ state }),
      },
      requestSignal,
    );
    if (response.status !== 204) throw new Error('probe-control-status');
  };
  const observations = async (): Promise<Observation[]> => {
    const response = await probeFetch(`${baseUrl}/probe/observations`, { headers: auth }, signal);
    if (response.status !== 200) throw new Error('probe-observations-status');
    return response.json();
  };
  const result: NativeProbeResult = {
    name,
    ids: [],
    opens: 0,
    retries: 0,
    status: 0,
    transport: 'sse',
    error: null,
    observations: [],
    cleaned: false,
  };
  let cursor = name === 'blocked' ? '1' : name === 'stale-cursor' ? '4' : name === 'held-revoke' ? '2' : '';
  let source: EventSource<'receipt' | 'auth-error'> | undefined;
  let restart: ReturnType<typeof setTimeout> | undefined;
  let abortCase: (() => void) | undefined;
  const controller = new AbortController();
  let finished = false;
  let revokeStarted = false;
  const close = () => {
    if (restart) clearTimeout(restart);
    restart = undefined;
    source?.removeAllEventListeners();
    source?.close();
    source = undefined;
  };
  try {
    if (signal?.aborted) throw new Error('probe-case-aborted');
    await control(name === 'blocked' || name === 'expired' || name === 'revoked' ? name : 'active', signal);
    const before = (await observations()).length;
    await new Promise<void>((resolve, reject) => {
      const deadline = setTimeout(() => done(new Error('probe-case-deadline')), 8000);
      function done(error?: Error) {
        if (finished) return;
        finished = true;
        clearTimeout(deadline);
        close();
        controller.abort();
        if (error) reject(error);
        else resolve();
      }
      abortCase = () => done(new Error('probe-case-aborted'));
      signal?.addEventListener('abort', abortCase);
      if (signal?.aborted) {
        abortCase();
        return;
      }
      const emit = (id: string, data: unknown) => {
        if (!['1', '2', '3'].includes(id) || result.ids.includes(id) || typeof data !== 'object' || data === null || (data as { schema?: unknown }).schema !== 'receipt/v1')
          throw new Error('probe-receipt-contract');
        result.ids.push(id);
        cursor = id;
      };
      const poll = async () => {
        close();
        result.transport = 'poll';
        const response = await probeFetch(`${baseUrl}/probe/bearer/poll`, { headers: { ...auth, 'Last-Event-ID': cursor } }, controller.signal);
        result.status = response.status;
        if (!response.ok) {
          result.error = parseFailure(await response.text());
          done();
          return;
        }
        const body = (await response.json()) as {
          items: { id: string; data: unknown }[];
          lastEventId: string;
        };
        for (const item of body.items) emit(item.id, item.data);
        if (body.lastEventId !== cursor) throw new Error('probe-poll-cursor');
        done();
      };
      const transportFailure = () => {
        close();
        if (result.retries < 2) {
          result.retries++;
          restart = setTimeout(open, 100);
        } else void poll().catch(() => done(new Error('probe-poll-transport')));
      };
      const open = () => {
        close();
        if (finished) return;
        result.opens++;
        source = new EventSource(`${baseUrl}/probe/bearer/events`, {
          headers: { ...auth, ...(cursor ? { 'Last-Event-ID': cursor } : {}) },
          pollingInterval: 0,
          timeoutBeforeConnection: 0,
          timeout: 0,
          debug: false,
          withCredentials: false,
        });
        source.addEventListener('open', () => {
          result.status = 200;
        });
        source.addEventListener('receipt', (event) => {
          try {
            emit(event.lastEventId ?? '', JSON.parse(event.data ?? ''));
            if (name === 'replay' && cursor === '1') {
              close();
              restart = setTimeout(open, 250);
            } else if (name === 'held-revoke' && cursor === '3' && !revokeStarted) {
              revokeStarted = true;
              void control('revoked', controller.signal).catch(() => done(new Error('probe-revoke-control')));
            } else if (cursor === '3') done();
          } catch {
            done(new Error('probe-receipt-contract'));
          }
        });
        source.addEventListener('auth-error', (event) => {
          try {
            result.error = parseFailure(event.data ?? '');
            done();
          } catch {
            done(new Error('probe-auth-event-contract'));
          }
        });
        source.addEventListener('error', (event) => {
          if (event.type !== 'error' || event.xhrStatus === 0) {
            transportFailure();
            return;
          }
          // RN SSE can expose a partial HTTP error at LOADING; decode only the completed body.
          if (event.xhrState !== 4) return;
          try {
            result.status = event.xhrStatus;
            result.error = parseFailure(event.message);
            if (name === 'blocked' && event.xhrStatus === 503 && result.error.code === 'stream-blocked') {
              result.error = null;
              void poll().catch(() => done(new Error('probe-poll-transport')));
            } else if (result.error.class === 'denied' || result.error.class === 'stale-version') done();
            else done(new Error('probe-unexpected-http'));
          } catch {
            done(new Error('probe-error-contract'));
          }
        });
      };
      open();
    });
    await wait(350);
    result.observations = (await observations()).slice(before).filter((item) => item.path.endsWith('/events') || item.path.endsWith('/poll'));
    const streams = result.observations.filter((item) => item.method === 'GET' && item.path.endsWith('/events'));
    const polls = result.observations.filter((item) => item.path.endsWith('/poll'));
    const expectedIds = name === 'replay' ? ['1', '2', '3'] : name === 'blocked' ? ['2', '3'] : name === 'held-revoke' ? ['3'] : [];
    if (JSON.stringify(result.ids) !== JSON.stringify(expectedIds)) throw new Error('probe-ids');
    if (
      streams.length !== (name === 'replay' ? 2 : 1) ||
      polls.length !== (name === 'blocked' ? 1 : 0) ||
      result.retries !== 0 ||
      result.observations.some((item) => !item.authorization || item.cookie)
    )
      throw new Error('probe-request-count');
    if (name === 'replay' && streams[1].lastEventId !== '1') throw new Error('probe-replay-cursor');
    if (name === 'blocked' && (streams[0].status !== 503 || polls[0].status !== 200 || polls[0].lastEventId !== '1')) throw new Error('probe-poll-observation');
    if (name === 'expired' && (result.status !== 401 || result.error?.code !== 'session-expired')) throw new Error('probe-expired');
    if (name === 'revoked' && (result.status !== 403 || result.error?.code !== 'session-revoked')) throw new Error('probe-revoked');
    if (name === 'stale-cursor' && (result.status !== 409 || result.error?.class !== 'stale-version' || result.error.currentVersion !== '3')) throw new Error('probe-stale-cursor');
    if (name === 'held-revoke' && result.error?.code !== 'session-revoked') throw new Error('probe-held-revoke');
    if (result.error?.retry.retryable) throw new Error('probe-terminal-retryable');
    return result;
  } finally {
    if (abortCase) signal?.removeEventListener('abort', abortCase);
    close();
    controller.abort();
    result.cleaned = source === undefined && restart === undefined;
    await control('active');
  }
}
