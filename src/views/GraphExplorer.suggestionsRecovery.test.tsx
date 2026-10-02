import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { GraphExplorer } from './GraphExplorer';
import type { Graph, Item } from '../lib/api';
import { publishLiveMessage, setLiveConnected, subscribeLiveMessages } from '../lib/live';

const item = (id: string): Item => ({ id, kind: 'Issue', title: id, status: 'open', blockedBy: 0, unblocks: 0 });
const hits = (prefix: string) => Array.from({ length: 11 }, (_, i) => item(`${prefix}/${i}`));
const load = async (id: string): Promise<Graph> => ({ root: id, depth: 1, nodes: [item(id)], edges: [] });
type Mode = 'center' | 'link';

function LiveGraph({ search }: { search: (q: string) => Promise<Item[]> }) {
  const [reload, setReload] = useState(0);
  useEffect(() => subscribeLiveMessages(() => setReload((n) => n + 1)), []);
  return <GraphExplorer rootId="issue/1" load={load} search={search} reload={reload} />;
}

afterEach(() => { setLiveConnected(false); vi.useRealTimers(); });
const flush = () => act(async () => {});
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const push = () => act(async () => publishLiveMessage({ schemaVersion: 1, cursor: 1, id: 1, kind: 'title_update', ts: '2026-10-02T00:00:00Z', summary: 'suggestions changed', nodes: ['issue/9'], nodeCount: 1 }));
const values = (mode: Mode) => Array.from(document.querySelectorAll<HTMLOptionElement>(`#${mode === 'center' ? 'graph-roots' : 'graph-link-targets'} option`), (option) => option.value);

async function fixture(mode: Mode, search: (q: string) => Promise<Item[]>) {
  vi.useFakeTimers();
  setLiveConnected(true);
  const mounted = render(<LiveGraph search={search} />);
  await flush();
  if (mode === 'link') fireEvent.click(screen.getByRole('button', { name: 'Link items' }));
  const input = mode === 'center' ? screen.getByLabelText('Center node') : within(screen.getByRole('form', { name: 'Link two items' })).getByLabelText('blocks to');
  fireEvent.change(input, { target: { value: 'target' } });
  await flush();
  return { ...mounted, input };
}

test.each(['center', 'link'] as const)('pushed %s suggestions retry repeated503 through capped backoff, preserve choices, and stop after success', async (mode) => {
  const delays = [500, 1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000];
  const search = vi.fn<(q: string) => Promise<Item[]>>().mockResolvedValueOnce(hits('before'));
  for (const _ of delays) search.mockRejectedValueOnce(new Error('search request failed: 503'));
  search.mockResolvedValue(hits('after'));
  const { input } = await fixture(mode, search);
  expect(values(mode)).toEqual(hits('before').slice(0, 8).map((item) => item.id));
  await advance(60_000);
  expect(search).toHaveBeenCalledTimes(1);
  await push();
  expect(values(mode)).toEqual(hits('before').slice(0, 8).map((item) => item.id));
  for (const [index, delay] of delays.entries()) {
    await advance(delay - 1);
    expect(search).toHaveBeenCalledTimes(index + 2);
    await advance(1);
    expect(search).toHaveBeenCalledTimes(index + 3);
  }
  expect(values(mode)).toEqual(hits('after').slice(0, 8).map((item) => item.id));
  expect(input).toHaveValue('target');
  expect(search.mock.calls.every(([query]) => query === 'target')).toBe(true);
  await advance(90_000);
  expect(search).toHaveBeenCalledTimes(delays.length + 2);
});

test.each(['center', 'link'] as const)('%s query replacement cancels queued recovery and rejects an in-flight obsolete result', async (mode) => {
  let oldReply!: (items: Item[]) => void;
  const search = vi.fn<(q: string) => Promise<Item[]>>()
    .mockResolvedValueOnce(hits('before'))
    .mockRejectedValueOnce(new Error('search request failed: 503'))
    .mockImplementationOnce(() => new Promise((resolve) => { oldReply = resolve; }))
    .mockResolvedValue(hits('replacement'));
  const { input } = await fixture(mode, search);
  await push();
  await advance(500);
  expect(search).toHaveBeenCalledTimes(3);
  fireEvent.change(input, { target: { value: 'replacement' } });
  expect(values(mode)).toEqual([]);
  await flush();
  expect(values(mode)).toEqual(hits('replacement').slice(0, 8).map((item) => item.id));
  await act(async () => oldReply(hits('obsolete')));
  await advance(60_000);
  expect(values(mode)).toEqual(hits('replacement').slice(0, 8).map((item) => item.id));
  expect(search.mock.calls).toEqual([['target'], ['target'], ['target'], ['replacement']]);
});

test.each(['center', 'link'] as const)('%s query replacement before retry cancels the old timer', async (mode) => {
  const search = vi.fn<(q: string) => Promise<Item[]>>().mockResolvedValueOnce(hits('before'))
    .mockRejectedValueOnce(new Error('search request failed: 503')).mockResolvedValue(hits('replacement'));
  const { input } = await fixture(mode, search);
  await push();
  fireEvent.change(input, { target: { value: 'replacement' } });
  await flush();
  await advance(60_000);
  expect(search.mock.calls).toEqual([['target'], ['target'], ['replacement']]);
  expect(values(mode)).toEqual(hits('replacement').slice(0, 8).map((item) => item.id));
});

test.each(['center', 'link'] as const)('%s graph selection change rejects a held recovery from the previous item', async (mode) => {
  let oldReply!: (items: Item[]) => void;
  const targets = vi.fn<(q: string) => Promise<Item[]>>().mockResolvedValueOnce(hits('before'))
    .mockRejectedValueOnce(new Error('search request failed: 503'))
    .mockImplementationOnce(() => new Promise((resolve) => { oldReply = resolve; }))
    .mockResolvedValue(hits('replacement'));
  const search = (query: string) => query === 'target' ? targets(query) : Promise.resolve([]);
  await fixture(mode, search);
  await push(); await advance(500); expect(targets).toHaveBeenCalledTimes(3);
  if (mode === 'link') fireEvent.change(screen.getByLabelText('Center node'), { target: { value: 'issue/2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Explore' }));
  await flush();
  const current = mode === 'center' ? [] : hits('replacement').slice(0, 8).map((item) => item.id);
  expect(values(mode)).toEqual(current);
  await act(async () => oldReply(hits('obsolete')));
  await advance(60_000);
  expect(values(mode)).toEqual(current);
  expect(targets).toHaveBeenCalledTimes(mode === 'center' ? 3 : 4);
});

test.each(['center', 'link'] as const)('%s unmount cancels a queued retry and a late failed recovery', async (mode) => {
  const search = vi.fn<(q: string) => Promise<Item[]>>().mockResolvedValueOnce(hits('before')).mockRejectedValue(new Error('search request failed: 503'));
  const first = await fixture(mode, search);
  await push();
  first.unmount();
  await advance(60_000);
  expect(search).toHaveBeenCalledTimes(2);

  let rejectLate!: (error: Error) => void;
  const pending = vi.fn<(q: string) => Promise<Item[]>>().mockResolvedValueOnce(hits('before'))
    .mockRejectedValueOnce(new Error('search request failed: 503'))
    .mockImplementationOnce(() => new Promise((_, reject) => { rejectLate = reject; }));
  const second = await fixture(mode, pending);
  await push(); await advance(500);
  expect(pending).toHaveBeenCalledTimes(3);
  second.unmount();
  await act(async () => rejectLate(new Error('search request failed: 503')));
  await advance(60_000);
  expect(pending).toHaveBeenCalledTimes(3);
});

test.each(['center', 'link'] as const)('%s terminal failure and short query leave no automatic recovery', async (mode) => {
  const search = vi.fn<(q: string) => Promise<Item[]>>().mockResolvedValueOnce(hits('before')).mockRejectedValue(new Error('search request failed: 403'));
  const { input } = await fixture(mode, search);
  await push(); await advance(60_000);
  expect(search).toHaveBeenCalledTimes(2);
  fireEvent.change(input, { target: { value: 'x' } });
  await flush(); await push(); await advance(60_000);
  expect(values(mode)).toEqual([]);
  expect(search).toHaveBeenCalledTimes(2);
});
