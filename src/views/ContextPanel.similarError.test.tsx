import { act, render, screen, within } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { ContextPanel } from './ContextPanel';
import type { Context, ScoredItem } from '../lib/api';
import { publishLiveMessage, setLiveConnected } from '../lib/live';

afterEach(() => { setLiveConnected(false); vi.useRealTimers(); vi.unstubAllGlobals(); });

const packet: Context = { item: { id: 'adr/current', kind: 'ADR', title: 'Current decision', status: 'accepted', blockedBy: 0, unblocks: 0 }, related: [], blockers: [], links: [], steps: [], gather: [], stackTrace: [] };
const hit = (title: string): ScoredItem => ({ item: { id: title, kind: 'Issue', title, status: 'open', blockedBy: 0, unblocks: 0 }, score: 0.8 });
const empty = async () => [];
const load = async () => packet;
const region = () => screen.getByRole('region', { name: 'Similar' });

function fixture(initial: ScoredItem[], disabled = false) {
  vi.useFakeTimers();
  setLiveConnected(true);
  let requests = 0;
  const fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, 'http://localhost');
    if (url.pathname !== '/api/similar') throw new Error('fixture refuses unexpected request');
    requests++;
    if (disabled || requests === 2) return new Response(JSON.stringify({ title: 'Service Unavailable', status: 503, detail: disabled ? 'similar: embedding backend not configured' : 'temporary edge unavailable' }), { status: 503, headers: { 'Content-Type': 'application/problem+json' } });
    return new Response(JSON.stringify({ items: requests === 1 ? initial : [hit('Recovered similar item')] }), { headers: { 'Content-Type': 'application/json' } });
  });
  vi.stubGlobal('fetch', fetch);
  const panel = (reload: number, sourceStatusReload = 0) => <ContextPanel id="adr/current" load={load} people={empty} history={empty} search={empty} reload={reload} sourceStatusReload={sourceStatusReload} />;
  const view = render(panel(0));
  const push = () => {
    act(() => publishLiveMessage({ schemaVersion: 1, id: 1, cursor: 1, kind: 'set-status', ts: '2026-10-01T00:00:00Z', summary: 'selected item changed', nodes: ['adr/current'] }));
    view.rerender(panel(1));
  };
  const sourceStatus = (cursor: number) => {
    act(() => publishLiveMessage({ schemaVersion: 1, id: cursor, cursor, kind: 'source_status', ts: '2026-10-01T00:00:00Z', summary: '' }));
    view.rerender(panel(0, cursor));
  };
  return { fetch, push, sourceStatus };
}

test('only the canonical disabled Similar error renders the deployment-off label and stops retries', async () => {
  const f = fixture([], true);
  await act(async () => {});
  expect(region()).toHaveTextContent('Similarity is off: this deployment has no embedding backend.');
  expect(region()).not.toHaveTextContent('Similar items did not load');
  await act(async () => { await vi.advanceTimersByTimeAsync(90_000); });
  expect(f.fetch).toHaveBeenCalledTimes(1);
});

test('source status invalidations keep canonical disabled Similar visible without another request', async () => {
  const f = fixture([], true);
  await act(async () => {});
  expect(region()).toHaveTextContent('Similarity is off: this deployment has no embedding backend.');
  expect(f.fetch).toHaveBeenCalledTimes(1);
  f.sourceStatus(1);
  await act(async () => {});
  f.sourceStatus(2);
  await act(async () => { await vi.advanceTimersByTimeAsync(90_000); });
  expect(region()).toHaveTextContent('Similarity is off: this deployment has no embedding backend.');
  expect(region()).not.toHaveTextContent('Similar items did not load');
  expect(f.fetch).toHaveBeenCalledTimes(1);
});

test('temporary Similar503 renders a load failure then recovers without an off label or healthy polling', async () => {
  const f = fixture([]);
  await act(async () => {});
  f.push();
  await act(async () => {});
  expect(region()).toHaveTextContent('Similar items did not load (similar request failed: 503).');
  expect(region()).not.toHaveTextContent('Similarity is off');
  await act(async () => { await vi.advanceTimersByTimeAsync(500); });
  expect(region()).toHaveTextContent('Recovered similar item');
  expect(region()).not.toHaveTextContent('did not load');
  await act(async () => { await vi.advanceTimersByTimeAsync(90_000); });
  expect(f.fetch).toHaveBeenCalledTimes(3);
});

test('failed Similar refresh keeps accepted rows visible beside the actual error until recovery replaces them', async () => {
  const f = fixture([hit('Previously accepted similar item')]);
  await act(async () => {});
  expect(within(region()).getByRole('button', { name: /Previously accepted/ })).toBeInTheDocument();
  f.push();
  await act(async () => {});
  expect(within(region()).getByRole('button', { name: /Previously accepted/ })).toBeInTheDocument();
  expect(region()).toHaveTextContent('Similar items did not load');
  await act(async () => { await vi.advanceTimersByTimeAsync(500); });
  expect(region()).toHaveTextContent('Recovered similar item');
  expect(region()).not.toHaveTextContent('Previously accepted');
});

test('knowledge content invalidation keeps canonical disabled Similar without another request', async () => {
  const f = fixture([], true);
  await act(async () => {});
  expect(region()).toHaveTextContent('Similarity is off: this deployment has no embedding backend.');
  act(() => publishLiveMessage({ schemaVersion: 1, id: 1, cursor: 1, kind: 'knowledge_sync', ts: '2026-10-05T00:00:00Z', summary: 'synced file', nodes: ['adr/current'], nodeCount: 1 }));
  await act(async () => { await vi.advanceTimersByTimeAsync(300); });
  expect(region()).toHaveTextContent('Similarity is off: this deployment has no embedding backend.');
  expect(f.fetch).toHaveBeenCalledTimes(1);
});
