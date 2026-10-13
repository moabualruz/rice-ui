import { createTauriTokenStore } from '@moabualruz/rice-ui-core';
import { getTauriVersion } from '@tauri-apps/api/app';
import { invoke } from '@tauri-apps/api/core';

type Failure = { class: string; code: string; retry: { retryable: boolean }; currentVersion?: string };
type Observation = { method: string; path: string; origin: string; authorization: boolean; cookie: boolean; lastEventId: string; status: number };
type Summary = { transport: string; ids: string[]; opens: number; retries: number; error: Failure | null };
type ReferenceProbe = {
  control(base: string, token: string, state: string): Promise<void>;
  session(base: string, token: string): Promise<number>;
  subscribe(options: { baseUrl: string; token?: string; mode?: string; lastEventId?: string; stopAt?: string; onEvent?: (event: { id: string }) => void }): Promise<Summary>;
};
const baseUrl = 'http://127.0.0.1:8798';
const reportsUrl = 'http://127.0.0.1:18798';
const names = ['replay', 'blocked', 'expired', 'revoked', 'stale-cursor', 'held-revoke'];
const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const failure = (value: Failure | null): Failure | null =>
  value
    ? {
        class: value.class,
        code: value.code,
        retry: { retryable: value.retry.retryable },
        ...(value.currentVersion ? { currentVersion: value.currentVersion } : {}),
      }
    : null;
async function main() {
  const probe = (globalThis as typeof globalThis & { probe: ReferenceProbe }).probe;
  const platform = navigator.platform.startsWith('Mac') ? 'macos' : navigator.platform.startsWith('Win') ? 'windows' : 'linux';
  const results = {
    platform,
    origin: location.origin,
    tauriVersion: await getTauriVersion(),
    baseUrl,
    fixtureSha: '',
    transportVersion: 'fetch-event-source@2.0.1',
    secureStore: false,
    cleared: false,
    cases: [] as {
      name: string;
      ids: string[];
      opens: number;
      retries: number;
      status: number;
      transport: string;
      error: Failure | null;
      observations: Observation[];
      cleaned: boolean;
    }[],
    ok: false,
    phase: 'fixture',
    cookieSessionStatus: 0,
    cookieDenied: false,
    unlistedReadable: false,
    unlistedBrowserAttemptObserved: false,
    unlistedOriginDenied: false,
  };
  const store = createTauriTokenStore(invoke, `family-client-${crypto.randomUUID()}`);
  const getObservations = async (token: string) => {
    const response = await fetch(`${baseUrl}/probe/observations`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(3000) });
    if (response.status !== 200) throw new Error('probe-observations-status');
    return (await response.json()) as Observation[];
  };
  try {
    const response = await fetch(`${reportsUrl}/fixture`, { signal: AbortSignal.timeout(3000) });
    if (response.status !== 200) throw new Error('probe-fixture-status');
    const fixture = (await response.json()) as { token: string; fixtureSha: string };
    if (!fixture.token || !/^[a-f0-9]{40}$/.test(fixture.fixtureSha)) throw new Error('probe-fixture-contract');
    results.fixtureSha = fixture.fixtureSha;
    await store.set(fixture.token);
    const token = await store.get();
    if (token !== fixture.token) throw new Error('probe-secure-store');
    results.secureStore = true;
    for (const name of names) {
      results.phase = name;
      await probe.control(baseUrl, token, ['blocked', 'expired', 'revoked'].includes(name) ? name : 'active');
      const before = (await getObservations(token)).length;
      let revoke: Promise<void> | undefined;
      const summary = await probe.subscribe({
        baseUrl,
        token,
        lastEventId: name === 'blocked' ? '1' : name === 'stale-cursor' ? '4' : name === 'held-revoke' ? '2' : '',
        ...(name === 'held-revoke'
          ? {
              stopAt: '',
              onEvent: (event: { id: string }) => {
                if (event.id === '3') revoke = probe.control(baseUrl, token, 'revoked');
              },
            }
          : {}),
      });
      if (revoke) await revoke;
      await pause(350);
      const observations = (await getObservations(token)).slice(before).filter((row) => row.path.endsWith('/events') || row.path.endsWith('/poll'));
      const streams = observations.filter((row) => row.method === 'GET' && row.path.endsWith('/events'));
      const polls = observations.filter((row) => row.method === 'GET' && row.path.endsWith('/poll'));
      const ids = name === 'replay' ? ['1', '2', '3'] : name === 'blocked' ? ['2', '3'] : name === 'held-revoke' ? ['3'] : [];
      if (JSON.stringify(summary.ids) !== JSON.stringify(ids) || streams.length !== (name === 'replay' ? 2 : 1) || polls.length !== (name === 'blocked' ? 1 : 0))
        throw new Error('probe-counts');
      if (streams.some((row) => !row.authorization || row.cookie || row.origin !== location.origin)) throw new Error('probe-bearer-origin');
      if (name === 'replay' && streams[1].lastEventId !== '1') throw new Error('probe-replay-cursor');
      if (name === 'blocked' && (streams[0].status !== 503 || polls[0].status !== 200 || polls[0].lastEventId !== '1')) throw new Error('probe-poll');
      if (name === 'expired' && (streams[0].status !== 401 || summary.error?.code !== 'session-expired')) throw new Error('probe-expired');
      if (name === 'revoked' && (streams[0].status !== 403 || summary.error?.code !== 'session-revoked')) throw new Error('probe-revoked');
      if (name === 'stale-cursor' && (streams[0].status !== 409 || summary.error?.class !== 'stale-version' || summary.error.currentVersion !== '3'))
        throw new Error('probe-stale');
      if (name === 'held-revoke' && summary.error?.code !== 'session-revoked') throw new Error('probe-held');
      if (summary.error?.retry.retryable) throw new Error('probe-terminal-retry');
      results.cases.push({
        name,
        ids: summary.ids,
        opens: summary.opens,
        retries: summary.retries,
        status: polls[0]?.status ?? streams[0].status,
        transport: summary.transport,
        error: failure(summary.error),
        observations,
        cleaned: true,
      });
    }
    results.phase = 'cookie';
    await probe.control(baseUrl, token, 'active');
    results.cookieSessionStatus = await probe.session(baseUrl, token);
    const cookie = await probe.subscribe({ baseUrl, mode: 'cookie' });
    results.cookieDenied = cookie.ids.length === 0 && cookie.error?.class === 'denied' && !cookie.error.retry.retryable && cookie.opens === 1;
    results.phase = 'unlisted';
    const started = await fetch(`${reportsUrl}/unlisted-start`, { signal: AbortSignal.timeout(3000) });
    if (started.status !== 200) throw new Error('probe-unlisted-start');
    const { id } = (await started.json()) as { id: string };
    if (!/^[a-f0-9-]{36}$/u.test(id)) throw new Error('probe-unlisted-attempt');
    try {
      const response = await fetch(`http://127.0.0.1:8799/probe/bearer/poll/${id}`, { headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(3000) });
      await response.text();
      results.unlistedReadable = true;
    } catch {
      results.unlistedReadable = false;
    }
    const observed = await fetch(`${reportsUrl}/unlisted-observed/${id}`, { signal: AbortSignal.timeout(3000) });
    if (observed.status !== 200) throw new Error('probe-unlisted-observation');
    const observation = (await observed.json()) as { browserAttemptObserved: boolean; originDenied: boolean };
    results.unlistedBrowserAttemptObserved = observation.browserAttemptObserved === true;
    results.unlistedOriginDenied = observation.originDenied === true;
    if (!results.unlistedBrowserAttemptObserved) throw new Error('probe-unlisted-setup-no-request');
    results.ok =
      results.cases.length === names.length &&
      results.cookieSessionStatus === 403 &&
      results.cookieDenied &&
      !results.unlistedReadable &&
      results.unlistedBrowserAttemptObserved &&
      results.unlistedOriginDenied;
  } catch {
    results.ok = false;
  } finally {
    try {
      await store.clear();
      results.cleared = (await store.get()) === null;
    } catch {
      results.cleared = false;
    }
  }
  results.ok = results.ok && results.secureStore && results.cleared;
  const output = document.getElementById('out');
  if (output) output.textContent = JSON.stringify(results);
  document.title = results.ok ? 'family client pass' : 'family client fail';
  await fetch(`${reportsUrl}/report`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(results), signal: AbortSignal.timeout(3000) });
}
void main().catch(() => {
  document.title = 'family client setup failed';
});
