import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { ContextPanel } from './ContextPanel';
import type { Context, Item, ScoredItem } from '../lib/api';

const item = (id: string, kind = 'Issue', status = 'open'): Item => ({ id, kind, title: id, status, blockedBy: 0, unblocks: 0 });
const packet = (id: string): Context => ({ item: item(id, 'ADR'), related: id === 'adr/current' ? [{ rel: 'supersedes', dir: 'out', item: item('adr/older', 'ADR') }] : [], blockers: [], links: [], steps: [], gather: [], stackTrace: [] });
const scored = (status = 'up', kind = 'Source'): ScoredItem[] => [{ item: item(`${kind.toLowerCase()}/similar`, kind, status), score: 0.8 }];
const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
};

test('Source only in Similar refreshes its status without packet, decision-log, history, people, report or target reads', async () => {
  let status = 'up';
  const load = vi.fn(async (id: string) => packet(id));
  const similar = vi.fn(async () => scored(status));
  const people = vi.fn(async () => []);
  const history = vi.fn(async () => []);
  const search = vi.fn(async () => []);
  const sourceReport = vi.fn();
  const view = (sourceStatusReload: number, sourcesReload = 0) => <ContextPanel id="adr/current" load={load} similar={similar} people={people} history={history} search={search} sourceReport={sourceReport} sourceStatusReload={sourceStatusReload} sourcesReload={sourcesReload} />;
  const { rerender } = render(view(0));
  await waitFor(() => expect(screen.getByRole('region', { name: 'Decision log' })).toHaveTextContent('adr/older'));
  const region = () => screen.getByRole('region', { name: 'Similar' });
  await waitFor(() => expect(region()).toHaveTextContent('Up'));
  fireEvent.change(screen.getByPlaceholderText('Search a title or id'), { target: { value: 'draft target' } });
  await waitFor(() => expect(search).toHaveBeenCalledTimes(1));
  status = 'failing';
  rerender(view(1));
  await waitFor(() => expect(region()).toHaveTextContent('Failing'));
  expect(similar).toHaveBeenCalledTimes(2);
  expect(load.mock.calls.map(([id]) => id)).toEqual(['adr/current', 'adr/older']);
  expect([people, history, search, sourceReport].map((read) => read.mock.calls.length)).toEqual([1, 1, 1, 0]);
  expect(screen.getByPlaceholderText('Search a title or id')).toHaveValue('draft target');
  rerender(view(1, 1));
  await act(async () => {});
  expect(similar).toHaveBeenCalledTimes(2);
});

test.each([{ result: [] }, { result: scored('open', 'Issue') }])('a known Similar result without Sources stays idle after source status and report events ($result)', async ({ result }) => {
  const similar = vi.fn(async () => result);
  const load = vi.fn(async (id: string) => packet(id));
  const empty = async () => [];
  const view = (sourceStatusReload: number, sourcesReload = 0) => <ContextPanel id="adr/current" load={load} similar={similar} people={empty} history={empty} search={empty} sourceStatusReload={sourceStatusReload} sourcesReload={sourcesReload} />;
  const { rerender } = render(view(4));
  await waitFor(() => expect(screen.getByRole('region', { name: 'Similar' })).toHaveTextContent(result.length ? 'issue/similar' : 'Nothing similar yet.'));
  expect(similar).toHaveBeenCalledTimes(1);
  rerender(view(5, 1));
  await act(async () => {});
  expect(similar).toHaveBeenCalledTimes(1);
});

test('an initially pending Similar query reconciles a source event and rejects a later stale answer', async () => {
  const old = deferred<ScoredItem[]>();
  const similar = vi.fn< (id: string) => Promise<ScoredItem[]> >().mockReturnValueOnce(old.promise).mockResolvedValue(scored('failing'));
  const load = async (id: string) => packet(id);
  const empty = async () => [];
  const view = (sourceStatusReload: number) => <ContextPanel id="adr/current" load={load} similar={similar} people={empty} history={empty} search={empty} sourceStatusReload={sourceStatusReload} />;
  const { rerender } = render(view(0));
  await screen.findByRole('heading', { level: 2, name: 'adr/current' });
  rerender(view(1));
  await waitFor(() => expect(screen.getByRole('region', { name: 'Similar' })).toHaveTextContent('Failing'));
  await act(async () => old.resolve(scored('up')));
  expect(screen.getByRole('region', { name: 'Similar' })).toHaveTextContent('Failing');
  expect(similar).toHaveBeenCalledTimes(2);
});

test.each(['provider', 'selected id'])('a pending replacement %s cannot reuse an old no-Source Similar result', async (replacement) => {
  const pending = deferred<ScoredItem[]>();
  const first = vi.fn(async () => scored('open', 'Issue'));
  const next = vi.fn<(id: string) => Promise<ScoredItem[]>>().mockReturnValueOnce(pending.promise).mockResolvedValue(scored('failing'));
  const similar = vi.fn<(id: string) => Promise<ScoredItem[]>>().mockResolvedValueOnce(scored('open', 'Issue')).mockReturnValueOnce(pending.promise).mockResolvedValue(scored('failing'));
  const load = async (id: string) => packet(id);
  const empty = async () => [];
  const view = (changed: boolean, sourceStatusReload: number) => <ContextPanel id={changed && replacement === 'selected id' ? 'adr/next' : 'adr/current'} load={load} similar={replacement === 'provider' ? changed ? next : first : similar} people={empty} history={empty} search={empty} sourceStatusReload={sourceStatusReload} />;
  const { rerender } = render(view(false, 0));
  await waitFor(() => expect(screen.getByRole('region', { name: 'Similar' })).toHaveTextContent('issue/similar'));
  rerender(view(true, 0));
  await waitFor(() => expect(replacement === 'provider' ? next : similar).toHaveBeenCalledTimes(replacement === 'provider' ? 1 : 2));
  expect(screen.getByRole('region', { name: 'Similar' })).not.toHaveTextContent('issue/similar');
  rerender(view(true, 1));
  await waitFor(() => expect(screen.getByRole('region', { name: 'Similar' })).toHaveTextContent('Failing'));
  await act(async () => pending.resolve(scored('up')));
  expect(screen.getByRole('region', { name: 'Similar' })).toHaveTextContent('Failing');
});
