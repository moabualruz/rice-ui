import { act, render, screen, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { ContextPanel } from './ContextPanel';
import { SimilarityNotConfigured, watch, type Context, type WatchMessage } from '../lib/api';
import { publishLiveMessage } from '../lib/live';

const item = (id: string, title = id, status = 'resolved') => ({ id, kind: 'ADR', title, status, blockedBy: 0, unblocks: 0 });
const packet = (id: string, next: string | undefined, title: string, status = 'resolved'): Context => ({
  item: item(id), blockers: [], related: next ? [{ rel: 'supersedes', dir: 'out', item: item(next, title, status) }] : [],
  links: [], steps: [], gather: [], stackTrace: [],
});
const log = () => screen.getByRole('region', { name: 'Decision log' });
const settle = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 300)); });

function fixture() {
  let title = 'Distant decision before';
  let status = 'resolved';
  const load = vi.fn(async (id: string) => id === 'adr/a' ? packet(id, 'adr/b', 'Immediate decision')
    : id === 'adr/b' ? packet(id, 'adr/c', title, status) : packet(id, undefined, ''));
  const people = vi.fn(async () => []);
  const history = vi.fn(async () => []);
  const search = vi.fn(async () => []);
  const similar = vi.fn(async () => { throw new SimilarityNotConfigured(); });
  let source: { onmessage: ((e: { data: string }) => void) | null; onopen: (() => void) | null } | undefined;
  vi.stubGlobal('EventSource', class {
    onmessage: ((e: { data: string }) => void) | null = null;
    onopen: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor() { source = this; }
    close() {}
  });
  const decoded = vi.fn((event: WatchMessage | null) => { if (event) publishLiveMessage(event); });
  const stop = watch(decoded);
  source!.onopen!();
  let cursor = 0;
  const push = (nodes?: string[], over: Partial<WatchMessage> = {}) => {
    const envelope = { schemaVersion: 1, id: ++cursor, cursor, ts: '2026-10-05T00:00:00Z', kind: 'knowledge_sync', summary: 'synced knowledge file',
      ...(nodes ? { nodes, nodeCount: nodes.length } : {}), ...over };
    act(() => source!.onmessage!({ data: JSON.stringify(envelope) }));
    // A malformed fixture must fail here rather than masquerading as conservative reset evidence.
    expect(decoded).toHaveBeenLastCalledWith(envelope);
  };
  const panel = (provider: (id: string) => Promise<Context> = load) => <ContextPanel id="adr/a" load={provider} people={people} history={history} search={search} similar={similar} />;
  const view = render(panel());
  return { load, people, history, search, similar, push, view, panel,
    change: () => { title = 'Distant decision after'; status = 'open'; },
    close: () => { view.unmount(); stop(); vi.unstubAllGlobals(); } };
}

test('decoded distant knowledge edit refreshes the accepted ADR chain without core or secondary reads', async () => {
  const f = fixture();
  try {
    await waitFor(() => expect(log()).toHaveTextContent('Distant decision before'));
    expect(f.load.mock.calls.map(([id]) => id)).toEqual(['adr/a', 'adr/b', 'adr/c']);
    f.change();
    f.push(['adr/c', 'kb:unchanged-folder']);
    await waitFor(() => expect(log()).toHaveTextContent('Distant decision after'));
    expect(log()).toHaveTextContent('Ready');
    expect(f.load.mock.calls.map(([id]) => id)).toEqual(['adr/a', 'adr/b', 'adr/c', 'adr/b', 'adr/c']);
    expect([f.people, f.history, f.search, f.similar].map(read => read.mock.calls.length)).toEqual([1, 1, 0, 1]);
    f.push(['adr/unrelated', 'kb:unchanged-folder']);
    await settle();
    expect(f.load).toHaveBeenCalledTimes(5);
    expect(f.history).toHaveBeenCalledTimes(1);
  } finally { f.close(); }
});

test('decoded unknown and truncated knowledge edits reconcile an accepted ADR chain', async () => {
  const f = fixture();
  try {
    await waitFor(() => expect(log()).toHaveTextContent('Distant decision before'));
    f.change();
    f.push();
    await waitFor(() => expect(log()).toHaveTextContent('Distant decision after'));
    const before = f.load.mock.calls.length;
    f.push(['adr/unrelated'], { truncated: true, nodeCount: 2 });
    await settle();
    expect(f.load.mock.calls.length).toBeGreaterThan(before);
    expect(log()).toHaveTextContent('Distant decision after');
  } finally { f.close(); }
});

test('pending replacement ADR query cannot borrow old accepted chain IDs or accept a stale chain answer', async () => {
  const f = fixture();
  try {
    await waitFor(() => expect(log()).toHaveTextContent('Distant decision before'));
    let release!: (value: Context) => void;
    const held = new Promise<Context>(resolve => { release = resolve; });
    let calls = 0;
    const replacement = vi.fn(async (id: string) => {
      if (id === 'adr/a') return packet(id, 'adr/new-b', 'Replacement decision');
      if (id === 'adr/new-b') return ++calls === 1 ? held : packet(id, 'adr/new-c', 'Replacement current decision');
      return packet(id, undefined, '');
    });
    f.view.rerender(f.panel(replacement));
    await waitFor(() => expect(replacement.mock.calls.some(([id]) => id === 'adr/new-b')).toBe(true));
    f.push(['adr/unrelated']);
    await waitFor(() => expect(log()).toHaveTextContent('Replacement current decision'));
    expect(replacement.mock.calls.filter(([id]) => id === 'adr/a')).toHaveLength(1);
    await act(async () => { release(packet('adr/new-b', 'adr/obsolete', 'Stale replacement decision')); });
    await settle();
    expect(log()).toHaveTextContent('Replacement current decision');
    expect(log()).not.toHaveTextContent('Stale replacement decision');
    const before = replacement.mock.calls.length;
    f.push(['adr/c']);
    await settle();
    expect(replacement.mock.calls.length).toBe(before);
  } finally { f.close(); }
});
