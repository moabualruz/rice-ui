import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import App from './App';

afterEach(() => vi.unstubAllGlobals());

// Stub fetch so the list ops return a labelled item per endpoint, and config returns settings.
function stubApi() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.startsWith('/api/config')) {
        return new Response(
          JSON.stringify({ mode: 'solo', isolation: 'shared', addr: ':8799', storePath: 'x.db', sources: [] }),
        );
      }
      const op = url.replace('/api/', '');
      return new Response(
        JSON.stringify({ items: [{ id: op, kind: 'Issue', title: `${op} item`, status: 'open', blockedBy: 0, unblocks: 0 }] }),
      );
    }),
  );
}

test('shows the frontier by default and switches screens via the nav', async () => {
  stubApi();
  render(<App />);

  await waitFor(() => expect(screen.getByText('frontier item')).toBeInTheDocument());

  fireEvent.click(screen.getByRole('button', { name: 'Incidents' }));
  await waitFor(() => expect(screen.getByText('incidents item')).toBeInTheDocument());

  fireEvent.click(screen.getByRole('button', { name: 'Config' }));
  await waitFor(() => expect(screen.getByText('solo')).toBeInTheDocument());
});

test('fleetToCards maps FleetHealth to machine cards plus queue and pipelines cards', async () => {
  const { fleetToCards } = await import('./App');
  const item = (id: string, title: string, status: string) => ({ id, kind: 'Machine', title, status, blockedBy: 0, unblocks: 0 });
  const cards = fleetToCards({
    machines: [
      { machine: item('agent:mkh-pc', 'mkh-pc', 'up'), runners: [item('r1', 'r1', 'busy')], capabilities: [], health: { cpu: 0.25 }, healthy: true },
      { machine: item('agent:laptop', 'laptop', 'down'), runners: [], capabilities: [], health: {}, healthy: false },
    ],
    queueDepth: 3,
    unhealthy: ['agent:laptop'],
  });
  expect(cards.map((c) => c.label)).toEqual(['mkh-pc', 'laptop', 'runner-queues', 'pipelines']);
  expect(cards[0].detail).toBe('up · 1 runners · cpu 25%');
  expect(cards[1].detail).toBe('down · 0 runners');
  expect(cards[2].detail).toBe('3 queued or running');
  expect(cards[3].detail).toBe('1 need attention');
});
