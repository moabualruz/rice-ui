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
