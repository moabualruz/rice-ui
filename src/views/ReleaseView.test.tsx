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

test('the packet shows the release fields, the progress meter and the open count', async () => {
  const full = { ...plan, version: '0.2.0', nextVersion: '0.3.0', supersedes: [it('rel/0', 'Release', 'v0.1', 'released')] };
  render(<ReleaseView id="rel/1" load={async () => full} />);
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
  render(<ReleaseView id="rel/1" load={async () => plan} onOpen={open} />);
  const remaining = await screen.findByRole('region', { name: 'Remaining' });
  fireEvent.click(within(remaining).getByRole('button', { name: /last thing/ }));
  expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: 'i/9' }));
});

test('a remaining title truncates inside the drawer and keeps the full title as its tooltip', async () => {
  render(<ReleaseView id="rel/1" load={async () => plan} />);
  const remaining = await screen.findByRole('region', { name: 'Remaining' });
  const title = within(remaining).getByTitle('last thing');
  expect(title).toHaveTextContent('last thing');
  expect(title.className).not.toBe('');
});

test('release notes are grouped by section', async () => {
  const notes = { ...plan, notes: [{ section: 'Added' as const, items: [it('i/1', 'Issue', 'webhook receiver', 'resolved'), it('pr/7', 'PullRequest', 'add the receiver', 'merged')] }] };
  render(<ReleaseView id="rel/1" load={async () => notes} />);
  const region = await screen.findByRole('region', { name: 'Release notes' });
  const added = within(region).getByRole('list', { name: 'Added' });
  expect(added).toHaveTextContent('webhook receiver');
  expect(added).toHaveTextContent('add the receiver');
});

test("a mirrored release's body entries list under their Keep a Changelog headings, and its contents open", async () => {
  const open = vi.fn();
  const pr = it('github:o/r:pr/12', 'PullRequest', 'feat: the release drawer', 'resolved');
  const mirrored = {
    ...plan,
    status: 'released',
    remaining: [],
    contents: [pr],
    body: '### Added\n- the release drawer',
    notes: [
      { section: 'Added' as const, items: [], entries: ['the release drawer'] },
      { section: 'Security' as const, items: [], entries: ['signed archives'] },
    ],
  };
  render(<ReleaseView id="rel/1" load={async () => mirrored} onOpen={open} />);
  const region = await screen.findByRole('region', { name: 'Release notes' });
  expect(within(region).getByRole('heading', { level: 3, name: 'Security' })).toBeInTheDocument();
  expect(within(region).getByRole('list', { name: 'Added' })).toHaveTextContent('the release drawer');
  expect(screen.queryByRole('region', { name: 'Notes as published' })).toBeNull();
  const contents = screen.getByRole('region', { name: 'Contents' });
  fireEvent.click(within(contents).getByRole('button', { name: /the release drawer/ }));
  expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: 'github:o/r:pr/12' }));
});

test('a body without Keep a Changelog headings shows as the notes as published', async () => {
  const raw = { ...plan, body: "## What's Changed\n* Release/v0.6.0 beta by @dev" };
  render(<ReleaseView id="rel/1" load={async () => raw} />);
  const notes = await screen.findByRole('region', { name: 'Notes as published' });
  expect(notes).toHaveTextContent("What's Changed");
  expect(notes).toHaveTextContent('Release/v0.6.0 beta by @dev');
});

test('Ship is held with a reason until the plan is shippable, and opening the release writes nothing', async () => {
  const write = vi.fn(async (_m: Mutation[]) => ({ applied: 1 }));
  render(<ReleaseView id="rel/1" load={async () => plan} write={write} />);
  const ship = await screen.findByRole('button', { name: 'Ship release' });
  expect(ship).toBeDisabled();
  expect(screen.getByText(/1 still open; the gate holds/)).toBeInTheDocument();
  expect(write).not.toHaveBeenCalled();
});

test('a shippable plan enables Ship, which releases through mutate and reloads', async () => {
  const ready = { ...plan, done: 4, open: 0, shippable: true, remaining: [] };
  const load = vi.fn(async () => ready);
  const write = vi.fn(async (_m: Mutation[]) => ({ applied: 1 }));
  render(<ReleaseView id="rel/1" load={load} write={write} />);
  expect(await screen.findByText('Shippable')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Ship release' }));
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  expect(write).toHaveBeenCalledWith([{ op: 'set-status', id: 'rel/1', status: 'released' }]);
});

test('a refused ship shows the reason', async () => {
  const write = vi.fn(async () => {
    throw new Error('mutate failed: 403 not allowed to write rel/1');
  });
  const ready = { ...plan, done: 4, open: 0, shippable: true, remaining: [] };
  render(<ReleaseView id="rel/1" load={async () => ready} write={write} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ship release' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('mutate failed: 403 not allowed to write rel/1'));
});

test('an empty release says nothing targets it; a terminal release offers no Ship', async () => {
  const { unmount } = render(<ReleaseView id="rel/1" load={async () => ({ ...plan, total: 0, done: 0, open: 0, remaining: [] })} />);
  expect(await screen.findByText('Nothing targets this release yet.')).toBeInTheDocument();
  unmount();
  for (const status of ['released', 'yanked', 'deprecated']) {
    const { unmount: u } = render(<ReleaseView id="rel/1" load={async () => ({ ...plan, status })} />);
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
  render(<ReleaseView id="rel/1" load={load} />);
  expect(screen.getByRole('status', { name: 'Loading release' })).toBeInTheDocument();
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('release request failed: 404'));
  fail = false;
  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByRole('heading', { level: 2, name: 'v0.2' })).toBeInTheDocument();
});

test('reload refetches the same release', async () => {
  const load = vi.fn(async () => plan);
  const { rerender } = render(<ReleaseView id="rel/1" load={load} reload={0} />);
  expect(await screen.findByRole('heading', { level: 2, name: 'v0.2' })).toBeInTheDocument();

  rerender(<ReleaseView id="rel/1" load={load} reload={1} />);

  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  expect(screen.getByRole('heading', { level: 2, name: 'v0.2' })).toBeInTheDocument();
});
