import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { ReleaseView } from './ReleaseView';
import { type Mutation, type ReleasePlan } from '../lib/api';

const it = (id: string, kind: string, title: string, status: string) => ({ id, kind, title, status, blockedBy: 0, unblocks: 0 });
const plan: ReleasePlan = {
  release: it('rel/1', 'Release', 'v0.2', 'active'),
  status: 'active',
  total: 4,
  done: 3,
  open: 1,
  shippable: false,
  remaining: [it('i/9', 'Issue', 'last thing', 'open')],
  contents: [],
  notes: [],
  supersedes: [],
  changelog: '',
};
const hold = async () => ({ decision: 'rollback' });

test('the packet shows the release fields, the progress meter and the open count', async () => {
  const full = { ...plan, version: '0.2.0', nextVersion: '0.3.0', supersedes: [it('rel/0', 'Release', 'v0.1', 'released')] };
  render(<ReleaseView id="rel/1" load={async () => full} gate={hold} />);
  expect(await screen.findByRole('heading', { level: 2, name: 'v0.2' })).toBeInTheDocument();
  const fields = screen.getByLabelText('Release fields');
  expect(fields).toHaveTextContent('statusActive');
  expect(fields).toHaveTextContent('version0.2.0');
  expect(fields).toHaveTextContent('next version0.3.0');
  expect(fields).toHaveTextContent('supersedesv0.1');
  expect(screen.getByRole('img', { name: 'Release progress 75 percent' })).toBeInTheDocument();
  expect(screen.getByText('3 of 4 done (75%)')).toBeInTheDocument();
  expect(screen.getByText('1 still open')).toBeInTheDocument();
});

test('remaining items are buttons that open them', async () => {
  const open = vi.fn();
  render(<ReleaseView id="rel/1" load={async () => plan} gate={hold} onOpen={open} />);
  const remaining = await screen.findByRole('region', { name: 'Remaining' });
  fireEvent.click(within(remaining).getByRole('button', { name: /last thing/ }));
  expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: 'i/9' }));
});

test('a remaining title truncates inside the drawer and keeps the full title as its tooltip', async () => {
  render(<ReleaseView id="rel/1" load={async () => plan} gate={hold} />);
  const remaining = await screen.findByRole('region', { name: 'Remaining' });
  const title = within(remaining).getByTitle('last thing');
  expect(title).toHaveTextContent('last thing');
  expect(title.className).not.toBe('');
});

test('release notes are grouped by section', async () => {
  const notes = { ...plan, notes: [{ section: 'Added' as const, items: [it('i/1', 'Issue', 'webhook receiver', 'resolved'), it('pr/7', 'PullRequest', 'add the receiver', 'merged')] }] };
  render(<ReleaseView id="rel/1" load={async () => notes} gate={hold} />);
  const region = await screen.findByRole('region', { name: 'Release notes' });
  const added = within(region).getByRole('list', { name: 'Added' });
  expect(added).toHaveTextContent('webhook receiver');
  expect(added).toHaveTextContent('add the receiver');
});

test('Ship is held with a reason until the gate promotes; the gate is asked at the share done', async () => {
  const gate = vi.fn(hold);
  render(<ReleaseView id="rel/1" load={async () => plan} gate={gate} />);
  const ship = await screen.findByRole('button', { name: 'Ship release' });
  await waitFor(() => expect(gate).toHaveBeenCalledWith('rel/1', 0.75, 1));
  expect(ship).toBeDisabled();
  expect(screen.getByText(/1 still open; the gate holds/)).toBeInTheDocument();
});

test('a promoting gate enables Ship, which releases through mutate and reloads', async () => {
  const load = vi.fn(async () => plan);
  const write = vi.fn(async (_m: Mutation[]) => ({ applied: 1 }));
  render(<ReleaseView id="rel/1" load={load} write={write} gate={async () => ({ decision: 'promote' })} />);
  const ship = await screen.findByRole('button', { name: 'Ship release' });
  await waitFor(() => expect(ship).toBeEnabled());
  fireEvent.click(ship);
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  expect(write).toHaveBeenCalledWith([{ op: 'set-status', id: 'rel/1', status: 'released' }]);
});

test('a shippable plan ships even when the gate call fails; a refused ship shows the reason', async () => {
  const write = vi.fn(async () => {
    throw new Error('mutate failed: 403 not allowed to write rel/1');
  });
  const ready = { ...plan, done: 4, open: 0, shippable: true, remaining: [] };
  render(<ReleaseView id="rel/1" load={async () => ready} write={write} gate={async () => Promise.reject(new Error('down'))} />);
  expect(await screen.findByText('Shippable')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Ship release' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('mutate failed: 403 not allowed to write rel/1'));
});

test('an empty release says nothing targets it; a terminal release offers no Ship', async () => {
  const { unmount } = render(<ReleaseView id="rel/1" load={async () => ({ ...plan, total: 0, done: 0, open: 0, remaining: [] })} gate={hold} />);
  expect(await screen.findByText('Nothing targets this release yet.')).toBeInTheDocument();
  unmount();
  for (const status of ['released', 'yanked', 'deprecated']) {
    const { unmount: u } = render(<ReleaseView id="rel/1" load={async () => ({ ...plan, status })} gate={hold} />);
    await screen.findByRole('heading', { level: 2, name: 'v0.2' });
    expect(screen.queryByRole('button', { name: 'Ship release' })).toBeNull();
    u();
  }
});

test('a failed load reads as an error with a retry, and loading as a skeleton', async () => {
  let fail = true;
  const load = vi.fn(async () => {
    if (fail) throw new Error('release request failed: 404');
    return plan;
  });
  render(<ReleaseView id="rel/1" load={load} gate={hold} />);
  expect(screen.getByRole('status', { name: 'Loading release' })).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('release request failed: 404'));
  fail = false;
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('heading', { level: 2, name: 'v0.2' })).toBeInTheDocument();
});
