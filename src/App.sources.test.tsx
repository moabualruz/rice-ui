import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import App from './App';
import { pathOf } from './test/fetch';

afterEach(() => { vi.unstubAllGlobals(); localStorage.clear(); history.replaceState(null, '', '/'); });

test.each(['Source', 'view:sources', 'search?q=source'])('source-only events reconcile %s and its hidden packet without unrelated reads', async (route) => {
  localStorage.setItem('rice.scope', '');
  history.replaceState(null, '', `/#/${route}`);
  let receive: ((e: MessageEvent) => void) | null = null;
  vi.stubGlobal('EventSource', class { onopen = null; onerror = null; close() {} set onmessage(value: (e: MessageEvent) => void) { receive = value; } });
  const urls: string[] = [];
  let status = 'up';
  let error = '';
  let remaining = 50;
  const syncedAt = new Date(Date.now()).toISOString();
  const item = () => ({ id: 'github:fixture/source', kind: 'Source', title: 'Fixture source', status, blockedBy: 0, unblocks: 0 });
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
    const url = pathOf(input); urls.push(url);
    const reply = (value: unknown) => new Response(JSON.stringify(value));
    if (url.startsWith('/api/config')) return reply({ mode: 'solo', isolation: 'shared', sources: [], views: [{ id: 'sources', title: 'Saved sources', op: 'order', kind: 'Source' }] });
    if (url.startsWith('/api/order')) return reply({ ordered: url.includes('kind=Source') ? [item()] : [], cyclic: [] });
    if (url.startsWith('/api/search')) return reply({ items: [item()] });
    if (url.startsWith('/api/context/')) return reply({ item: item(), blockers: [], related: [], links: [] });
    if (url === '/api/sources') return reply({ sources: [{ name: item().id, kind: 'github', failing: !!error, stale: false, lastRun: syncedAt, lastSuccess: syncedAt, lastError: error, rateLimitRemaining: remaining }] });
    if (url.startsWith('/api/stats')) return reply({ scope: '', total: 1, frontierSize: 0, blocked: 0, openWork: [], byScope: [], byKind: [], byStatus: [], staleSources: [] });
    if (url === '/api/fleet') return reply({ machines: [], queueDepth: 0, unhealthy: [], pipelines: { running: 0, passed: 0, failed: 0 } });
    if (url.startsWith('/api/similar')) return reply({ items: [] });
    if (url.startsWith('/api/events')) return reply({ events: [] });
    return reply({ items: [] });
  }));
  render(<App />);
  const fields = await screen.findByLabelText('Item fields');
  await waitFor(() => expect(fields).toHaveTextContent('healthy'));
  const row = screen.getByRole('row', { name: /Fixture source/ });
  expect(row).toHaveAttribute('aria-selected', 'true');
  const packet = fields.closest('aside');
  expect(packet).toHaveAttribute('inert');
  const count = (prefix: string) => urls.filter((u) => u.startsWith(prefix)).length;
  const prefixes = [route.startsWith('search') ? '/api/search' : '/api/order?kind=Source', '/api/context/', '/api/sources', '/api/stats', '/api/fleet', '/api/config', '/api/events', '/api/similar', '/api/order?kind=Workspace', '/api/order?kind=Repository', '/api/order?kind=Person', '/api/order?kind=Team'];
  const baseline = prefixes.map(count);
  let cursor = 100;
  const emit = (kind: string) => act(() => receive?.(new MessageEvent('message', { data: JSON.stringify({ schemaVersion: 1, cursor: ++cursor, id: cursor, kind, ts: '2026-10-01T10:00:00Z', summary: '' }) })));
  status = 'failing'; error = 'fixture source failure';
  emit('source_status'); emit('source_status');
  await waitFor(() => expect(fields).toHaveTextContent('fixture source failure'));
  expect(within(row).getByText('Failing')).toBeInTheDocument();
  expect(fields).toHaveTextContent('Failing');
  expect(prefixes.map(count)).toEqual(baseline.map((n, i) => n + (i < 4 ? 1 : 0)));
  expect(row).toHaveAttribute('aria-selected', 'true');
  expect(location.hash).toBe(`#/${route}`);
  expect(packet).toHaveAttribute('inert');
  for (const kind of ['forge_hits', 'forge_rates', 'source_config']) {
    const before = prefixes.map(count);
    remaining -= 1;
    emit(kind);
    await waitFor(() => expect(fields).toHaveTextContent(`${remaining} source requests remaining`));
    expect(prefixes.map(count)).toEqual(before.map((n, i) => n + (i === 2 || kind === 'source_config' && i === 3 ? 1 : 0)));
  }
  if (route === 'Source') {
    fireEvent.click(screen.getByRole('button', { name: /Search items, repos, people/ }));
    const palette = await screen.findByRole('dialog', { name: 'Command palette' });
    const query = within(palette).getByPlaceholderText(/Search items/);
    fireEvent.change(query, { target: { value: 'source' } });
    await within(palette).findByText('Fixture source');
    const before = prefixes.map(count);
    const searches = count('/api/search');
    status = 'up'; error = '';
    emit('source_status');
    await waitFor(() => expect(within(row).getByText('Up')).toBeInTheDocument());
    await waitFor(() => expect(count('/api/search')).toBe(searches + 1));
    expect(prefixes.map(count)).toEqual(before.map((n, i) => n + (i < 4 ? 1 : 0)));
    expect(query).toHaveValue('source');
    expect(within(palette).getByText('Fixture source')).toBeInTheDocument();
  }
});
