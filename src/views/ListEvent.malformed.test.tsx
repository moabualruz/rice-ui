import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';
import { ContextPanel } from './ContextPanel';
import { statusOf } from '../lib/status';
import type { Context, Item } from '../lib/api';
test.each(['open', 'claimed', 'resolved'])('malformed Event %s remains an observation, not native work', async (status) => {
 const item: Item = { id: 'external:event', kind: 'Event', title: 'External observation', status, blockedBy: 0, unblocks: 0 };
 expect(statusOf(item).word).toBe('Unknown');
 const context: Context = { item, blockers: [], related: [], links: [], steps: [], gather: [], stackTrace: [] };
 render(<ContextPanel id={item.id} me="reviewer" load={async () => context} people={async () => []} history={async () => []} search={async () => []} similar={async () => []} sourceReport={async () => ({ sources: [] })} />);
 await screen.findByRole('heading', { name: 'External observation' });
 expect(screen.queryByRole('button', { name: /Grab this item|Reopen|Claimed|Not ready yet/ })).toBeNull();
 expect(screen.queryByText(/Grab it and do it/)).toBeNull();
 expect(screen.queryByLabelText('Status')).toBeNull();
 expect(screen.getByRole('button', { name: 'Open in graph' })).toBeInTheDocument();
});
