import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { ReleaseView } from './ReleaseView';
import { type Mutation, type ReleasePlan } from '../lib/api';

const plan: ReleasePlan = {
  release: { id: 'rel/1', kind: 'Release', title: 'v0.2', status: 'active', blockedBy: 0, unblocks: 0 },
  status: 'active',
  total: 4,
  done: 3,
  open: 1,
  shippable: false,
  remaining: [{ id: 'i/9', kind: 'Issue', title: 'last thing', status: 'open', blockedBy: 0, unblocks: 0 }],
  contents: [],
  notes: [],
  supersedes: [],
  changelog: '## [Unreleased]\n',
};

test('renders grouped notes, the version history and the next version', async () => {
  const full: ReleasePlan = {
    ...plan,
    nextVersion: '0.3.0',
    notes: [
      { section: 'Added', items: [{ id: 'i/1', kind: 'Issue', title: 'feat: search', status: 'resolved', blockedBy: 0, unblocks: 0 }] },
      { section: 'Fixed', items: [{ id: 'pr/2', kind: 'PullRequest', title: 'fix: crash', status: 'merged', blockedBy: 0, unblocks: 0 }] },
    ],
    supersedes: [{ id: 'rel/0', kind: 'Release', title: 'v0.1', status: 'released', blockedBy: 0, unblocks: 0 }],
  };
  render(<ReleaseView id="rel/1" onBack={() => {}} load={async () => full} />);
  await waitFor(() => expect(screen.getByText('v0.2')).toBeInTheDocument());
  expect(screen.getByRole('heading', { name: 'Added' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Fixed' })).toBeInTheDocument();
  expect(screen.getByText(/feat: search/)).toBeInTheDocument();
  expect(screen.getByText(/supersedes v0\.1/)).toBeInTheDocument();
  expect(screen.getByText(/next version 0\.3\.0/)).toBeInTheDocument();
});

test('mark released promotes the status through mutate and reloads', async () => {
  const load = vi.fn(async () => plan);
  const write = vi.fn(async (_m: Mutation[]) => ({ applied: 1 }));
  render(<ReleaseView id="rel/1" onBack={() => {}} load={load} write={write} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Mark released' }));
  await waitFor(() => expect(load).toHaveBeenCalledTimes(2));
  expect(write).toHaveBeenCalledWith([{ op: 'set-status', id: 'rel/1', status: 'released' }]);
});

test('only a planned or active release offers the promote action', async () => {
  for (const status of ['released', 'yanked', 'deprecated']) {
    const { unmount } = render(<ReleaseView id="rel/1" onBack={() => {}} load={async () => ({ ...plan, status })} />);
    await waitFor(() => expect(screen.getByText('v0.2')).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Mark released' })).toBeNull();
    unmount();
  }
});

test('renders the burndown rollup: progress percent and open remaining', async () => {
  render(<ReleaseView id="rel/1" onBack={() => {}} load={async () => plan} />);
  await waitFor(() => expect(screen.getByText('v0.2')).toBeInTheDocument());
  expect(screen.getByText(/3 of 4 done \(75%\)/)).toBeInTheDocument();
  expect(screen.getByText('1 still open')).toBeInTheDocument();
  expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '75');
  expect(screen.getByText(/last thing/)).toBeInTheDocument();
});

test('shows shippable when nothing is open', async () => {
  render(
    <ReleaseView id="rel/1" onBack={() => {}} load={async () => ({ ...plan, done: 4, open: 0, shippable: true, remaining: [] })} />,
  );
  await waitFor(() => expect(screen.getByText('shippable')).toBeInTheDocument());
});

test('back is a keyboard-reachable button that fires onBack, and the progress bar is named', async () => {
  const onBack = vi.fn();
  render(<ReleaseView id="rel/1" onBack={onBack} load={async () => plan} />);
  await waitFor(() => screen.getByText('v0.2'));
  const back = screen.getByRole('button', { name: /Back/ });
  back.focus();
  expect(back).toHaveFocus();
  fireEvent.click(back);
  expect(onBack).toHaveBeenCalledOnce();
  expect(screen.getByRole('progressbar', { name: 'Release progress' })).toBeInTheDocument();
});

test('renders the release notes grouped by section: shipped Issues, then the PullRequests that implement them', async () => {
  const done = (id: string, kind: string, title: string, status: string) => ({ id, kind, title, status, blockedBy: 0, unblocks: 0 });
  const shipped: ReleasePlan = {
    ...plan,
    notes: [
      { section: 'Added', items: [done('i/1', 'Issue', 'webhook receiver', 'resolved'), done('pr/7', 'PullRequest', 'add the receiver', 'merged')] },
    ],
  };
  render(<ReleaseView id="rel/1" onBack={() => {}} load={async () => shipped} />);
  const notes = await screen.findByRole('region', { name: 'Release notes' });
  const added = within(notes).getByRole('list', { name: 'Added' });
  expect(added).toHaveTextContent('webhook receiver');
  expect(added).toHaveTextContent('add the receiver');
});

test('a refused Mark released shows the server error', async () => {
  const write = vi.fn(async () => {
    throw new Error('mutate failed: 403 not allowed to write rel/1');
  });
  render(<ReleaseView id="rel/1" onBack={() => {}} load={async () => plan} write={write} />);
  fireEvent.click(await screen.findByRole('button', { name: 'Mark released' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('mutate failed: 403 not allowed to write rel/1'));
});
