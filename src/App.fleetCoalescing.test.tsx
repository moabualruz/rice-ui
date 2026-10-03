import { act, render } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import App from './App';
import { pathOf } from './test/fetch';

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); vi.unstubAllGlobals(); localStorage.clear(); history.replaceState(null, '', '/'); });

async function fixture() {
  vi.useFakeTimers();
  localStorage.setItem('rice.scope', '');
  history.replaceState(null, '', '/#/Issue');
  vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: true, addEventListener() {}, removeEventListener() {} }));
  const reads: string[] = [];
  const reply = (value: unknown) => new Response(JSON.stringify(value));
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const path = pathOf(input); reads.push(path);
    if (path === '/api/config') return reply({ mode: 'team', restricted: true, sources: [], views: [] });
    if (path.startsWith('/api/stats')) return reply({ scope: '', total: 0, frontierSize: 0, blocked: 0, openWork: [], byScope: [], byKind: [], byStatus: [], errorBudgets: [] });
    if (path === '/api/fleet') return reply({ machines: [], queueDepth: 0, unhealthy: [], pipelines: { running: 0, passed: 0, failed: 0 } });
    if (path === '/api/whoami') return reply({ person: 'person/reader', memberships: [{ scope: 'tenant/alpha', role: 'member' }] });
    if (path.startsWith('/api/order')) return reply({ ordered: [], cyclic: [] });
    if (path.startsWith('/api/events')) return reply({ events: [] });
    return reply({ items: [] });
  }));
  let receive: ((event: { data: string }) => void) | null = null;
  vi.stubGlobal('EventSource', class {
    set onmessage(value: (event: { data: string }) => void) { receive = value; }
    close() {}
  });
  const mounted = render(<App />);
  await act(async () => {});
  const count = (path: string) => reads.filter((read) => read === path).length;
  expect(count('/api/fleet')).toBe(1);
  expect(count('/api/whoami')).toBe(1);
  expect(count('/api/config')).toBe(1);
  const turns: (() => void)[] = [];
  const original = globalThis.setTimeout;
  vi.spyOn(globalThis, 'setTimeout').mockImplementation((callback, delay, ...args) => {
    if (delay === 250 && typeof callback === 'function') {
      turns.push(() => callback(...args));
      return original(() => {}, delay);
    }
    return original(callback, delay, ...args);
  });
  let cursor = 0;
  return { ...mounted, count, async push(kind: string, extra: Record<string, unknown> = {}) {
    act(() => receive?.({ data: JSON.stringify({ schemaVersion: 1, cursor: ++cursor, id: cursor, kind, ts: 't', summary: 'accepted writer change', ...extra }) }));
    // Each production timer callback gets its own React turn, matching separate browser tasks.
    // No timer delay or read-count bound is inflated to conceal the duplicate dependency.
    let callbacks = 0;
    while (turns.length) {
      expect(++callbacks).toBeLessThan(32);
      await act(async () => { turns.shift()!(); });
    }
  } };
}

for (const kind of ['sync', 'reset', 'bootstrap']) {
  test(`one ${kind} reconciles fleet once across separate shared/fleet timer turns`, async () => {
    const f = await fixture();
    await f.push(kind);
    expect(f.count('/api/fleet')).toBe(2);
    expect(f.count('/api/whoami')).toBe(2);
    expect(f.count('/api/config')).toBe(2);
    f.unmount();
  });
}

test('native Issue title remains fleet/config quiet and fleet events still refresh', async () => {
  const f = await fixture();
  await f.push('title_update', { nodeCount: 1, nodes: ['issue/a'] });
  expect(f.count('/api/fleet')).toBe(1);
  expect(f.count('/api/config')).toBe(1);
  await f.push('fleet');
  expect(f.count('/api/fleet')).toBe(2);
  expect(f.count('/api/whoami')).toBe(1);
  expect(f.count('/api/config')).toBe(1);
  f.unmount();
});
