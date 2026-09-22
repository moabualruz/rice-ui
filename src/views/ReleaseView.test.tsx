import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

import { ReleaseView } from './ReleaseView';
import { type ReleasePlan } from '../lib/api';

const plan: ReleasePlan = {
  release: { id: 'rel/1', kind: 'Release', title: 'v0.2', status: 'active', blockedBy: 0, unblocks: 0 },
  status: 'active',
  total: 4,
  done: 3,
  open: 1,
  shippable: false,
  remaining: [{ id: 'i/9', kind: 'Issue', title: 'last thing', status: 'open', blockedBy: 0, unblocks: 0 }],
  contents: [],
};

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

test('back button fires onBack', async () => {
  const onBack = vi.fn();
  render(<ReleaseView id="rel/1" onBack={onBack} load={async () => plan} />);
  await waitFor(() => screen.getByText('v0.2'));
  fireEvent.click(screen.getByText('← Back'));
  expect(onBack).toHaveBeenCalledOnce();
});
