import { act, fireEvent, render, screen } from '@testing-library/react';
import { useEffect, useState } from 'react';
import { afterEach, expect, test, vi } from 'vitest';
import { ContextPanel } from './ContextPanel';
import type { Context, Item } from '../lib/api';
import { publishLiveMessage, setLiveConnected, subscribeLiveMessages } from '../lib/live';

const item = (id: string): Item => ({ id, kind: 'Issue', title: id, status: 'open', blockedBy: 0, unblocks: 0 });
const hits = (prefix: string) => [item('issue/1'), ...Array.from({ length: 11 }, (_, i) => item(`${prefix}/${i}`))];
const load = async (id: string): Promise<Context> => ({ item: item(id), blockers: [], related: [], links: [], steps: [], gather: [], stackTrace: [] });
const empty = async () => [];
function LivePanel({ search, id = 'issue/1' }: { search: (q: string) => Promise<Item[]>; id?: string }) {
  const [reload, setReload] = useState(0);
  useEffect(() => subscribeLiveMessages(() => setReload((n) => n + 1)), []);
  return <ContextPanel id={id} load={load} people={empty} history={empty} similar={empty} search={search} reload={reload} />;
}

afterEach(() => { setLiveConnected(false); vi.useRealTimers(); });
const flush = () => act(async () => {});
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const push = () => act(async () => publishLiveMessage({ schemaVersion: 1, cursor: 1, id: 1, kind: 'title_update', ts: '2026-10-02T00:00:00Z', summary: 'targets changed', nodes: ['issue/9'], nodeCount: 1 }));
const values = () => Array.from(document.querySelectorAll<HTMLOptionElement>('#act-targets option'), (option) => option.value);
const expected = (prefix: string) => hits(prefix).filter((item) => item.id !== 'issue/1').slice(0, 8).map((item) => item.id);

async function fixture(search: (q: string) => Promise<Item[]>) {
  vi.useFakeTimers(); setLiveConnected(true);
  const mounted = render(<LivePanel search={search} />);
  await flush();
  const input = screen.getByLabelText('Link to');
  fireEvent.change(input, { target: { value: 'target' } });
  await flush();
  return { ...mounted, input };
}

test('one pushed link refresh retries repeated503 through the cap, preserves choices and drafts, then stays idle', async () => {
  const delays = [500, 1_000, 2_000, 4_000, 8_000, 16_000, 30_000, 30_000];
  const search = vi.fn<(q: string) => Promise<Item[]>>().mockResolvedValueOnce(hits('before'));
  for (const _ of delays) search.mockRejectedValueOnce(new Error('search request failed: 503'));
  search.mockResolvedValue(hits('after'));
  const { input } = await fixture(search);
  fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'done' } });
  expect(values()).toEqual(expected('before'));
  await advance(60_000); expect(search).toHaveBeenCalledTimes(1);
  await push();
  expect(values()).toEqual(expected('before'));
  for (const [index, delay] of delays.entries()) {
    await advance(delay - 1); expect(search).toHaveBeenCalledTimes(index + 2);
    await advance(1); expect(search).toHaveBeenCalledTimes(index + 3);
  }
  expect(values()).toEqual(expected('after'));
  expect(input).toHaveValue('target');
  expect(screen.getByLabelText('Status')).toHaveValue('done');
  expect(search.mock.calls.every(([q]) => q === 'target')).toBe(true);
  await advance(90_000); expect(search).toHaveBeenCalledTimes(delays.length + 2);
});

test('link query replacement clears old choices and rejects a held obsolete recovery', async () => {
  let oldReply!: (items: Item[]) => void;
  const search = vi.fn<(q: string) => Promise<Item[]>>().mockResolvedValueOnce(hits('before'))
    .mockRejectedValueOnce(new Error('search request failed: 503'))
    .mockImplementationOnce(() => new Promise((resolve) => { oldReply = resolve; }))
    .mockResolvedValue(hits('replacement'));
  const { input } = await fixture(search);
  await push(); await advance(500); expect(search).toHaveBeenCalledTimes(3);
  fireEvent.change(input, { target: { value: 'replacement' } });
  expect(values()).toEqual([]);
  await flush(); expect(values()).toEqual(expected('replacement'));
  await act(async () => oldReply(hits('obsolete')));
  await advance(60_000);
  expect(values()).toEqual(expected('replacement'));
  expect(search.mock.calls).toEqual([['target'], ['target'], ['target'], ['replacement']]);
});

test('changing the selected item rejects its held link response and applies the new self filter', async () => {
  let oldReply!: (items: Item[]) => void;
  const search = vi.fn<(q: string) => Promise<Item[]>>().mockResolvedValueOnce(hits('before'))
    .mockRejectedValueOnce(new Error('search request failed: 503'))
    .mockImplementationOnce(() => new Promise((resolve) => { oldReply = resolve; }))
    .mockResolvedValue([item('issue/2'), item('issue/1'), item('new target')]);
  const { rerender } = await fixture(search);
  await push(); await advance(500); expect(search).toHaveBeenCalledTimes(3);
  rerender(<LivePanel search={search} id="issue/2" />);
  await flush();
  expect(values()).toEqual(['issue/1', 'new target']);
  await act(async () => oldReply(hits('obsolete')));
  await advance(60_000);
  expect(values()).toEqual(['issue/1', 'new target']);
  expect(search).toHaveBeenCalledTimes(4);
});

test('link replacement before retry cancels the old timer', async () => {
  const search = vi.fn<(q: string) => Promise<Item[]>>().mockResolvedValueOnce(hits('before'))
    .mockRejectedValueOnce(new Error('search request failed: 503')).mockResolvedValue(hits('replacement'));
  const { input } = await fixture(search);
  await push();
  fireEvent.change(input, { target: { value: 'replacement' } });
  await flush(); await advance(60_000);
  expect(search.mock.calls).toEqual([['target'], ['target'], ['replacement']]);
  expect(values()).toEqual(expected('replacement'));
});

test('link unmount cancels queued retry and prevents late failure from scheduling another read', async () => {
  const search = vi.fn<(q: string) => Promise<Item[]>>().mockResolvedValueOnce(hits('before')).mockRejectedValue(new Error('search request failed: 503'));
  const first = await fixture(search);
  await push(); first.unmount(); await advance(60_000);
  expect(search).toHaveBeenCalledTimes(2);
  let rejectLate!: (error: Error) => void;
  const pending = vi.fn<(q: string) => Promise<Item[]>>().mockResolvedValueOnce(hits('before'))
    .mockRejectedValueOnce(new Error('search request failed: 503'))
    .mockImplementationOnce(() => new Promise((_, reject) => { rejectLate = reject; }));
  const second = await fixture(pending);
  await push(); await advance(500); expect(pending).toHaveBeenCalledTimes(3);
  second.unmount();
  await act(async () => rejectLate(new Error('search request failed: 503')));
  await advance(60_000); expect(pending).toHaveBeenCalledTimes(3);
});

test('terminal link refresh and short query schedule no recovery', async () => {
  const search = vi.fn<(q: string) => Promise<Item[]>>().mockResolvedValueOnce(hits('before')).mockRejectedValue(new Error('search request failed: 403'));
  const { input } = await fixture(search);
  await push(); await advance(60_000); expect(search).toHaveBeenCalledTimes(2);
  fireEvent.change(input, { target: { value: 'x' } });
  await flush(); await push(); await advance(60_000);
  expect(values()).toEqual([]); expect(search).toHaveBeenCalledTimes(2);
});
