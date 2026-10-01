import { act, render, screen, waitFor } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { ContextPanel } from './ContextPanel';
import type { Context, Item, Related } from '../lib/api';

const item = (id: string, kind = 'ADR', status = 'open'): Item => ({ id, kind, title: id, status, blockedBy: 0, unblocks: 0 });
test('an unrelated packet mounted after earlier source events reads core once', async () => {
  const load = vi.fn(async (): Promise<Context> => ({ item: item('issue/one', 'Issue'), related: [], blockers: [], links: [], steps: [], gather: [], stackTrace: [] }));
  const empty = async () => [];
  const view = (sourceStatusReload: number) => <ContextPanel id="issue/one" load={load} people={empty} history={empty} similar={empty} search={empty} sourceStatusReload={sourceStatusReload} />;
  const { rerender } = render(view(4));
  await screen.findByRole('heading', { name: 'issue/one', level: 2 });
  await act(async () => {});
  expect(load).toHaveBeenCalledTimes(1);
  rerender(view(5));
  await act(async () => {});
  expect(load).toHaveBeenCalledTimes(1);
});

test.each([false, true])('source status refreshes only a Source-bearing ADR core (%s), keeping the decision log and secondary reads', async (sourceBearing) => {
  let sourceStatus = 'up';
  const load = vi.fn(async (id: string): Promise<Context> => {
    const related: Related[] = id === 'adr/current' ? [{ rel: 'supersedes', dir: 'out', item: item('adr/older') }] : [];
    if (sourceBearing && id === 'adr/current') related.push({ rel: 'mirrors', dir: 'in', item: item('source/one', 'Source', sourceStatus) });
    return { item: item(id), blockers: [], links: [], steps: [], gather: [], related, stackTrace: [] };
  });
  const people = vi.fn(async () => []);
  const history = vi.fn(async () => []);
  const similar = vi.fn(async () => []);
  const search = vi.fn(async () => []);
  const view = (sourceStatusReload: number) => <ContextPanel id="adr/current" load={load} people={people} history={history} similar={similar} search={search} sourceStatusReload={sourceStatusReload} />;
  const { rerender } = render(view(0));
  await waitFor(() => expect(screen.getByRole('region', { name: 'Decision log' })).toHaveTextContent('adr/older'));
  expect(load.mock.calls.map(([id]) => id)).toEqual(['adr/current', 'adr/older']);
  sourceStatus = 'failing';
  rerender(view(1));
  await act(async () => {});
  await waitFor(() => {
    if (sourceBearing) expect(screen.getByRole('button', { name: /source\/one/ })).toHaveTextContent('Failing');
    expect(load.mock.calls.map(([id]) => id)).toEqual(sourceBearing ? ['adr/current', 'adr/older', 'adr/current'] : ['adr/current', 'adr/older']);
  });
  expect([people, history, similar, search].map((f) => f.mock.calls.length)).toEqual([1, 1, 1, 0]);
});
