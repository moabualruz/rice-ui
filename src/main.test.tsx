import { act, screen, within } from '@testing-library/react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, test, vi } from 'vitest';

vi.mock('react-dom/client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-dom/client')>();
  return { ...actual, createRoot: vi.fn(actual.createRoot) };
});

afterEach(() => {
  // Testing Library only owns roots mounted through its render helper. The real entry
  // creates its own root, so unmount it before jsdom is torn down and timers can fire.
  for (const result of vi.mocked(createRoot).mock.results) {
    if (result.type === 'return') act(() => result.value.unmount());
  }
  vi.unstubAllGlobals();
});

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
}, 15_000);
