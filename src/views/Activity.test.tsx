import { render, screen, waitFor, within } from '@testing-library/react';
import { expect, test } from 'vitest';

import { Activity } from './Activity';

test('lists events newest first as served', async () => {
  render(
    <Activity
      load={async () => [
        { id: 2, ts: '2026-09-22T10:01:00Z', kind: 'set-status', summary: 'set-status iss/1 = done' },
        { id: 1, ts: '2026-09-22T10:00:00Z', kind: 'upsert-node', summary: 'upsert-node iss/1' },
      ]}
    />,
  );
  const list = await screen.findByRole('list', { name: 'Activity' });
  const rows = within(list).getAllByRole('listitem');
  expect(rows[0]).toHaveTextContent('set-status iss/1 = done');
  expect(rows[1]).toHaveTextContent('upsert-node iss/1');
});

test('refetches when reload bumps', async () => {
  let n = 0;
  const load = async () => [{ id: ++n, ts: 't', kind: 'k', summary: `event ${n}` }];
  const { rerender } = render(<Activity load={load} reload={0} />);
  await screen.findByText('event 1');
  rerender(<Activity load={load} reload={1} />);
  await waitFor(() => expect(screen.getByText('event 2')).toBeInTheDocument());
});

test('shows an alert when events fail', async () => {
  render(
    <Activity
      load={async () => {
        throw new Error('events request failed: 500');
      }}
    />,
  );
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('500'));
});
