import { screen, within } from '@testing-library/react';
import { expect, test, vi } from 'vitest';

// The entry is what index.html loads: it must mount the shell into #root. Every request fails here,
// which the shell reports in place; the mount itself needs no backend.
test('the entry mounts the app shell into #root', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response('down', { status: 503 })));
  document.body.innerHTML = '<div id="root"></div>';

  await import('./main');

  const root = document.getElementById('root')!;
  expect(await within(root).findByRole('link', { name: 'rice-observe' })).toBeInTheDocument();
  expect(await screen.findByRole('navigation', { name: 'Active scope' })).toHaveTextContent('All workspaces');
  expect(await screen.findByRole('heading', { level: 1, name: 'Ready frontier' })).toBeInTheDocument();
}, 10_000);
