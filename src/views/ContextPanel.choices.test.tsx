import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { ContextPanel } from './ContextPanel';
import type { Context, Item, WatchMessage } from '../lib/api';
import { publishLiveMessage, setLiveConnected } from '../lib/live';

const item = (id: string, kind: string, title: string): Item => ({ id, kind, title, status: 'open', blockedBy: 0, unblocks: 0 });
const ctx: Context = { item: item('work', 'Issue', 'Work'), blockers: [], related: [], links: [], gather: [], steps: [], stackTrace: [] };
const empty = async () => [];
const load = async () => ctx;
const panel = (people: () => Promise<Item[]>, reload = 0) => <ContextPanel id="work" people={people} load={load} history={empty} similar={empty} search={empty} reload={reload} />;
const values = () => [...document.querySelectorAll<HTMLOptionElement>('#act-assignees option')].map((option) => option.value);
const flush = () => act(async () => {});
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const event = (kind = 'title_update', nodes = ['opaque'], changes?: WatchMessage['changes']): WatchMessage => ({ schemaVersion: 1, cursor: 1, id: 1, ts: '2026-10-02T00:00:00Z', summary: '', kind, nodes, nodeCount: nodes.length, changes });
const emit = (message: WatchMessage) => act(() => publishLiveMessage(message));
beforeEach(() => { vi.useFakeTimers(); setLiveConnected(true); });
afterEach(() => { setLiveConnected(false); vi.useRealTimers(); });

test('accepted opaque choice IDs and unknown membership reconcile choice data without core reads', async () => {
  let title = 'Before';
  const people = vi.fn(async () => [item('opaque', 'Person', title)]);
  const core = vi.fn(load);
  render(<ContextPanel id="work" people={people} load={core} history={empty} similar={empty} search={empty} />);
  await flush();
  const assignee = screen.getByLabelText('Assignee');
  fireEvent.change(assignee, { target: { value: 'Draft' } });
  title = 'After';
  emit(event()); emit(event());
  await advance(350);
  expect(values()).toEqual(['After']);
  expect(people).toHaveBeenCalledTimes(2);
  expect(core).toHaveBeenCalledTimes(1);
  expect(assignee).toHaveValue('Draft');
  title = 'Membership changed';
  emit(event('add-edge', ['unknown/team']));
  await advance(350);
  expect(values()).toEqual(['Membership changed']);
  expect(people).toHaveBeenCalledTimes(3);
  await advance(60_000);
  expect(people).toHaveBeenCalledTimes(3);
});

test('explicit Person and Team kinds reconcile while explicit unrelated kinds and telemetry remain quiet', async () => {
  const people = vi.fn(async () => []);
  render(panel(people)); await flush();
  for (const kind of ['search_index', 'stats_snapshot', 'machine_health', 'forge_rates', 'forge_hits', 'slo_error_budget', 'source_status']) emit(event(kind));
  emit(event('upsert-node', ['person/prefix-is-not-kind'], { 'person/prefix-is-not-kind': { kind: { old: 'Issue', new: 'Issue' } } }));
  await advance(350);
  expect(people).toHaveBeenCalledTimes(1);
  for (const kind of ['Person', 'Team']) {
    emit(event('upsert-node', ['opaque-new'], { 'opaque-new': { kind: { old: null, new: kind } } }));
    await advance(350);
  }
  expect(people).toHaveBeenCalledTimes(3);
});

test('an initially pending choice read reconciles after incomplete refs and rejects its late snapshot', async () => {
  let release!: (items: Item[]) => void;
  const people = vi.fn().mockImplementationOnce(() => new Promise<Item[]>((resolve) => { release = resolve; })).mockResolvedValue([item('new', 'Team', 'Current')]);
  render(panel(people)); await flush();
  emit({ ...event('upsert-node', []), truncated: true, nodeCount: 20 });
  await advance(350);
  expect(values()).toEqual(['Current']);
  await act(async () => release([item('old', 'Person', 'Late')]));
  expect(values()).toEqual(['Current']);
  expect(people).toHaveBeenCalledTimes(2);
});

test('parent reload supersedes separately timed duplicate bus work with one choice read', async () => {
  const people = vi.fn(async () => []);
  const { rerender } = render(panel(people)); await flush();
  emit(event()); emit(event());
  setTimeout(() => rerender(panel(people, 1)), 250);
  await advance(250);
  expect(people).toHaveBeenCalledTimes(2);
  await advance(1000);
  expect(people).toHaveBeenCalledTimes(2);
});

test('provider replacement rejects held responses, clears classification and cancels local work', async () => {
  let release!: (items: Item[]) => void;
  const first = vi.fn().mockResolvedValueOnce([item('opaque', 'Person', 'Original')]).mockImplementationOnce(() => new Promise<Item[]>((resolve) => { release = resolve; }));
  const next = vi.fn(async () => [item('next', 'Team', 'Replacement')]);
  const { rerender, unmount } = render(panel(first)); await flush();
  emit(event()); await advance(350);
  emit(event());
  rerender(panel(next)); await flush();
  await act(async () => release([item('opaque', 'Person', 'Obsolete')]));
  expect(values()).toEqual(['Replacement']);
  await advance(350);
  expect(first).toHaveBeenCalledTimes(2); expect(next).toHaveBeenCalledTimes(1);
  emit(event('upsert-node', ['opaque'], { opaque: { kind: { old: 'Issue', new: 'Issue' } } }));
  await advance(350);
  expect(next).toHaveBeenCalledTimes(1);
  emit(event()); unmount(); await advance(350);
  expect(next).toHaveBeenCalledTimes(1);
});

test('pushed choice refresh keeps retrying temporary503 with bounded backoff and stops after success', async () => {
  const people = vi.fn().mockResolvedValueOnce([item('opaque', 'Person', 'Before')]).mockRejectedValueOnce(new Error('order request failed: 503')).mockRejectedValueOnce(new Error('order request failed: 503')).mockResolvedValue([item('opaque', 'Person', 'After')]);
  render(panel(people)); await flush();
  emit(event()); await advance(350);
  expect(people).toHaveBeenCalledTimes(2);
  expect(values()).toEqual(['Before']);
  await advance(500); expect(people).toHaveBeenCalledTimes(3);
  await advance(1000); expect(people).toHaveBeenCalledTimes(4);
  expect(values()).toEqual(['After']);
  await advance(60_000); expect(people).toHaveBeenCalledTimes(4);
});
