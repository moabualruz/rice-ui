import { act, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ContextPanel } from './ContextPanel';
import { SimilarityNotConfigured, type Context, type Item, type ScoredItem, type WatchMessage } from '../lib/api';
import { publishLiveMessage, setLiveConnected } from '../lib/live';

const item = (id: string, title = id): Item => ({ id, title, kind: 'Issue', status: 'open', blockedBy: 0, unblocks: 0 });
const hit = (title: string): ScoredItem[] => [{ item: item('candidate', title), score: 1 }];
const event = (id: number, node = 'candidate'): WatchMessage => ({ schemaVersion: 1, id, cursor: id, kind: 'search_index', ts: '2026-10-01T00:00:00Z', summary: 'search index updated', nodes: [node], nodeCount: 1 });
const tick = async (ms = 0) => { await act(async () => { await vi.advanceTimersByTimeAsync(ms); }); };
const push = (...events: WatchMessage[]) => act(() => events.forEach(publishLiveMessage));

beforeEach(() => { vi.useFakeTimers(); setLiveConnected(true); });
afterEach(() => { setLiveConnected(false); vi.useRealTimers(); });

function fixture(similar = vi.fn<(id: string) => Promise<ScoredItem[]>>().mockResolvedValueOnce(hit('old match')).mockResolvedValue(hit('new match'))) {
  const load = vi.fn(async (id: string): Promise<Context> => ({ item: item(id), blockers: [], related: [], links: [], steps: [], gather: [], stackTrace: [] }));
  const people = vi.fn(async () => []);
  let historyCalls = 0;
  const history = vi.fn(async () => ++historyCalls === 1 ? [] : [{ id: 2, kind: 'search_index', ts: 't', summary: 'indexed selected node' }]);
  const search = vi.fn(async () => []);
  const view = (id = 'selected', provider = similar) => <ContextPanel id={id} load={load} people={people} history={history} search={search} similar={provider} />;
  return { ...render(view()), load, people, history, search, similar, view };
}

test('a candidate index burst reconciles only Similar once and stops after success', async () => {
  const f = fixture(); await tick();
  expect(screen.getByRole('region', { name: 'Similar' })).toHaveTextContent('old match');
  push(event(1), event(2, 'another candidate')); await tick(250);
  expect(screen.getByRole('region', { name: 'Similar' })).toHaveTextContent('new match');
  expect([f.load, f.people, f.history, f.search, f.similar].map((fn) => fn.mock.calls.length)).toEqual([1, 1, 1, 0, 2]);
  await tick(90_000); expect(f.similar).toHaveBeenCalledTimes(2);
});

test('indexing the selected node additionally reconciles History without reloading the packet', async () => {
  const f = fixture(); await tick(); push(event(1, 'selected'), event(2, 'selected')); await tick(250);
  expect(within(screen.getByRole('region', { name: 'History' })).getByRole('list')).toHaveTextContent('indexed selected node');
  expect(f.similar).toHaveBeenCalledTimes(2); expect(f.history).toHaveBeenCalledTimes(2);
  expect([f.load, f.people, f.search].map((fn) => fn.mock.calls.length)).toEqual([1, 1, 0]);
});

test.each(['empty', 'root404', 'pending'])('index invalidation recovers an initially %s Similar query', async (state) => {
  let resolveOld: (value: ScoredItem[]) => void = () => {};
  const similar = vi.fn<(id: string) => Promise<ScoredItem[]>>().mockImplementationOnce(() => state === 'pending'
    ? new Promise((resolve) => { resolveOld = resolve; })
    : state === 'root404' ? Promise.reject(new Error('similar request failed: 404')) : Promise.resolve([])).mockResolvedValue(hit('ready after index'));
  const f = fixture(similar); await tick(); push(event(1)); await tick(250);
  expect(screen.getByRole('region', { name: 'Similar' })).toHaveTextContent('ready after index');
  await act(async () => resolveOld(hit('stale earlier answer')));
  expect(screen.getByRole('region', { name: 'Similar' })).not.toHaveTextContent('stale earlier answer');
  expect(f.similar).toHaveBeenCalledTimes(2); expect(f.load).toHaveBeenCalledTimes(1);
});

test('canonical disabled Similar stays idle for the same provider but replacement remains eligible', async () => {
  const disabled = vi.fn<(id: string) => Promise<ScoredItem[]>>().mockRejectedValue(new SimilarityNotConfigured());
  const f = fixture(disabled); await tick(); push(event(1)); await tick(90_000);
  expect(disabled).toHaveBeenCalledTimes(1);
  push(event(2, 'selected')); await tick(250);
  expect(screen.getByRole('region', { name: 'History' })).toHaveTextContent('indexed selected node');
  expect(disabled).toHaveBeenCalledTimes(1); expect(f.history).toHaveBeenCalledTimes(2);
  let ready: (value: ScoredItem[]) => void = () => {};
  const next = vi.fn<(id: string) => Promise<ScoredItem[]>>().mockImplementationOnce(() => new Promise((resolve) => { ready = resolve; })).mockResolvedValue(hit('replacement ready'));
  f.rerender(f.view('selected', next)); await tick(); push(event(3)); await tick(250);
  expect(next).toHaveBeenCalledTimes(2); expect(screen.getByRole('region', { name: 'Similar' })).toHaveTextContent('replacement ready');
  await act(async () => ready(hit('old replacement answer')));
  expect(screen.getByRole('region', { name: 'Similar' })).not.toHaveTextContent('old replacement answer');
});

test('an index-triggered temporary503 retries only Similar then stays idle', async () => {
  const similar = vi.fn<(id: string) => Promise<ScoredItem[]>>().mockResolvedValueOnce(hit('old match')).mockRejectedValueOnce(new Error('similar request failed: 503')).mockResolvedValue(hit('recovered match'));
  const f = fixture(similar); await tick(); push(event(1)); await tick(250);
  expect(similar).toHaveBeenCalledTimes(2); await tick(499); expect(similar).toHaveBeenCalledTimes(2);
  await tick(1); expect(screen.getByRole('region', { name: 'Similar' })).toHaveTextContent('recovered match');
  await tick(90_000); expect(similar).toHaveBeenCalledTimes(3);
  expect([f.load, f.people, f.history].map((fn) => fn.mock.calls.length)).toEqual([1, 1, 1]);
});

test.each(['id', 'provider', 'unmount'])('pending index reconciliation is disposed on %s replacement', async (replacement) => {
  const f = fixture(); await tick(); push(event(1, 'selected'));
  const next = vi.fn<(id: string) => Promise<ScoredItem[]>>().mockResolvedValue(hit('next query'));
  if (replacement === 'unmount') f.unmount();
  else f.rerender(f.view(replacement === 'id' ? 'next id' : 'selected', replacement === 'provider' ? next : f.similar));
  await tick(1_000);
  expect(f.similar).toHaveBeenCalledTimes(replacement === 'id' ? 2 : 1);
  expect(next).toHaveBeenCalledTimes(replacement === 'provider' ? 1 : 0);
  expect(f.history).toHaveBeenCalledTimes(replacement === 'unmount' ? 1 : 2);
});

test('changing only the Similar provider preserves the pending selected History result', async () => {
  const f = fixture(); await tick(); push(event(1, 'selected'));
  const next = vi.fn<(id: string) => Promise<ScoredItem[]>>().mockResolvedValue(hit('new provider query'));
  f.rerender(f.view('selected', next)); await tick(250);
  expect(screen.getByRole('region', { name: 'History' })).toHaveTextContent('indexed selected node');
  expect(next).toHaveBeenCalledTimes(1); expect(f.similar).toHaveBeenCalledTimes(1);
  expect(f.history).toHaveBeenCalledTimes(2); expect(f.load).toHaveBeenCalledTimes(1);
});

test('a new reload request cannot reuse old disabled knowledge during Index invalidation', async () => {
  let resolveSnapshot: (value: ScoredItem[]) => void = () => {};
  const similar = vi.fn<(id: string) => Promise<ScoredItem[]>>()
    .mockRejectedValueOnce(new SimilarityNotConfigured())
    .mockImplementationOnce(() => new Promise((resolve) => { resolveSnapshot = resolve; }))
    .mockResolvedValue(hit('candidate indexed after reload began'));
  const f = fixture(similar); await tick();
  expect(screen.getByRole('region', { name: 'Similar' })).toHaveTextContent('Similarity is off');
  f.rerender(<ContextPanel id="selected" load={f.load} people={f.people} history={f.history} search={f.search} similar={similar} reload={1} />);
  await tick(); expect(similar).toHaveBeenCalledTimes(2);
  push(event(1)); await tick(250);
  await act(async () => resolveSnapshot([])); await tick();
  expect(screen.getByRole('region', { name: 'Similar' })).toHaveTextContent('candidate indexed after reload began');
  expect(similar).toHaveBeenCalledTimes(3);
});
