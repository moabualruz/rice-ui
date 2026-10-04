import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import App from './App';
import { pathOf } from './test/fetch';

afterEach(() => { vi.restoreAllMocks(); vi.useRealTimers(); vi.unstubAllGlobals(); localStorage.clear(); history.replaceState(null, '', '/'); });

async function fixture(route = 'Issue') {
  vi.useFakeTimers();
  localStorage.setItem('rice.scope', '');
  history.replaceState(null, '', `/#/${route}`);
  vi.stubGlobal('matchMedia', (media: string) => ({ media, matches: true, addEventListener() {}, removeEventListener() {} }));
  const reads: string[] = [];
  let address = ':8799';
  let pipelines = { running: 0, passed: 0, failed: 0 };
  const reply = (value: unknown) => new Response(JSON.stringify(value));
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const path = pathOf(input); reads.push(path);
    if (path === '/api/config') return reply({ mode: 'team', isolation: 'shared', restricted: route !== 'config', addr: address, storePath: 'fixture.db', sources: [], views: [], workspaces: [], defaultWorkspaces: [] });
    if (path === '/api/deps') return reply({ deps: [] });
    if (path === '/api/sources') return reply({ sources: [], identities: [] });
    if (path.startsWith('/api/stats')) return reply({ scope: '', total: 0, frontierSize: 0, blocked: 0, openWork: [], byScope: [], byKind: [], byStatus: [], errorBudgets: [] });
    if (path === '/api/fleet') return reply({ machines: [], queueDepth: 0, unhealthy: [], pipelines });
    if (path === '/api/whoami') return reply({ person: 'person/reader', memberships: [{ scope: 'tenant/alpha', role: route === 'config' ? 'owner' : 'member' }] });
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
  expect(count('/api/config')).toBe(route === 'config' ? 2 : 1);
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
  const deliver = (events: { kind: string; extra?: Record<string, unknown> }[]) => {
    act(() => {
      for (const { kind, extra } of events) receive?.({ data: JSON.stringify({ schemaVersion: 1, cursor: ++cursor, id: cursor, kind, ts: 't', summary: 'accepted writer change', ...extra }) });
    });
  };
  const flushTurns = async () => {
    // Each production timer callback gets its own React turn, matching separate browser tasks.
    // No timer delay or read-count bound is inflated to conceal the duplicate dependency.
    let callbacks = 0;
    while (turns.length) {
      expect(++callbacks).toBeLessThan(32);
      await act(async () => { turns.shift()!(); });
    }
  };
  return { ...mounted, count, setAddress(value: string) { address = value; }, setPipelines(value: typeof pipelines) { pipelines = value; }, async push(kind: string, extra: Record<string, unknown> = {}) {
    deliver([{ kind, extra }]);
    await flushTurns();
  }, async pushBurst(events: { kind: string; extra?: Record<string, unknown> }[]) {
    deliver(events);
    await flushTurns();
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

test('a pipeline title regrouping refreshes fleet totals while another entity view is open', async () => {
  const f = await fixture();
  f.setPipelines({ running: 0, passed: 1, failed: 1 });
  await f.push('title_update', { nodeCount: 1, nodes: ['pipeline/older'], pipelineSeriesChanged: true });
  expect(f.count('/api/fleet')).toBe(2);
  expect(f.count('/api/config')).toBe(1);
  expect(f.count('/api/whoami')).toBe(1);
  expect(screen.getByRole('heading', { level: 1, name: 'Issues' })).toBeInTheDocument();
  expect(screen.getByLabelText('Pipelines')).toHaveTextContent('1');
  f.unmount();
});

for (const order of ['pipeline-first', 'ordinary-first']) {
  test(`a ${order} title burst coalesces one pipeline fleet reconciliation`, async () => {
    const f = await fixture();
    f.setPipelines({ running: 0, passed: 1, failed: 1 });
    const pipeline = { kind: 'title_update', extra: { nodeCount: 1, nodes: ['pipeline/older'], pipelineSeriesChanged: true } };
    const ordinary = { kind: 'title_update', extra: { nodeCount: 1, nodes: ['issue/a'] } };
    await f.pushBurst(order === 'pipeline-first' ? [pipeline, ordinary] : [ordinary, pipeline]);
    expect(f.count('/api/fleet')).toBe(2);
    expect(f.count('/api/config')).toBe(1);
    expect(f.count('/api/whoami')).toBe(1);
    f.unmount();
  });
}

for (const node of ['issue/a', 'person/reader', 'tenant/alpha']) {
  test(`a title update for ${node} leaves the open configuration and dependency reports quiet`, async () => {
    const f = await fixture('config');
    expect(screen.getByRole('heading', { level: 1, name: 'Config' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Address' })).toHaveValue(':8799');
    fireEvent.change(screen.getByRole('textbox', { name: 'Address' }), { target: { value: ':draft' } });
    const before = Object.fromEntries(['/api/config', '/api/deps', '/api/sources', '/api/whoami'].map((path) => [path, f.count(path)]));
    await f.push('title_update', { nodeCount: 1, nodes: [node] });
    expect(f.count('/api/config')).toBe(before['/api/config']);
    expect(f.count('/api/deps')).toBe(before['/api/deps']);
    expect(f.count('/api/sources')).toBe(before['/api/sources']);
    expect(f.count('/api/whoami')).toBe(before['/api/whoami'] + (node === 'issue/a' ? 0 : 1));
    expect(screen.getByRole('textbox', { name: 'Address' })).toHaveValue(':draft');
    f.unmount();
  });
}

test('a configuration publication still reconciles its settings, reports and draft', async () => {
  const f = await fixture('config');
  expect(screen.getByRole('textbox', { name: 'Address' })).toHaveValue(':8799');
  fireEvent.change(screen.getByRole('textbox', { name: 'Store' }), { target: { value: 'draft.db' } });
  const before = Object.fromEntries(['/api/config', '/api/deps', '/api/sources'].map((path) => [path, f.count(path)]));
  f.setAddress(':8899');
  await f.push('config');
  expect(f.count('/api/config')).toBe(before['/api/config'] + 2);
  expect(f.count('/api/deps')).toBe(before['/api/deps'] + 1);
  expect(f.count('/api/sources')).toBe(before['/api/sources'] + 1);
  expect(screen.getByRole('textbox', { name: 'Address' })).toHaveValue(':8899');
  expect(screen.getByRole('textbox', { name: 'Store' })).toHaveValue('draft.db');
  f.unmount();
});

for (const order of ['title-first', 'config-first']) {
  test(`a ${order} burst preserves the configuration publication with one refresh per projection`, async () => {
    const f = await fixture('config');
    const before = Object.fromEntries(['/api/config', '/api/deps', '/api/sources'].map((path) => [path, f.count(path)]));
    f.setAddress(':8899');
    const title = { kind: 'title_update', extra: { nodes: ['issue/a'], nodeCount: 1 } };
    const config = { kind: 'config' };
    await f.pushBurst(order === 'title-first' ? [title, config] : [config, title]);
    expect(f.count('/api/config')).toBe(before['/api/config'] + 2);
    expect(f.count('/api/deps')).toBe(before['/api/deps'] + 1);
    expect(f.count('/api/sources')).toBe(before['/api/sources'] + 1);
    expect(screen.getByRole('textbox', { name: 'Address' })).toHaveValue(':8899');
    f.unmount();
  });
}

for (const kind of ['sync', 'reset', 'bootstrap']) {
  test(`the open configuration still reconciles on ${kind}`, async () => {
    const f = await fixture('config');
    const before = Object.fromEntries(['/api/config', '/api/deps', '/api/sources'].map((path) => [path, f.count(path)]));
    f.setAddress(':8899');
    await f.push(kind);
    expect(f.count('/api/config')).toBe(before['/api/config'] + 2);
    expect(f.count('/api/deps')).toBe(before['/api/deps'] + 1);
    expect(f.count('/api/sources')).toBe(before['/api/sources'] + 1);
    expect(screen.getByRole('textbox', { name: 'Address' })).toHaveValue(':8899');
    f.unmount();
  });
}
