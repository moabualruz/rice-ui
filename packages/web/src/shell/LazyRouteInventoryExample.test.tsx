import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import LazyRouteInventoryExample from './LazyRouteInventoryExample';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('loads inventory with its default heading', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ items: [{ id: 'widget', label: 'Widget' }] }))));
  render(<LazyRouteInventoryExample />);
  expect(screen.getByRole('heading', { name: 'Inventory route' })).toBeInTheDocument();
  expect(await screen.findByText('Widget')).toBeInTheDocument();
});

test('uses default copy for HTTP and network errors', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 503 }));
  vi.stubGlobal('fetch', fetch);
  render(<LazyRouteInventoryExample />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Inventory request failed: 503');

  cleanup();
  fetch.mockRejectedValueOnce(new Error('offline'));
  render(<LazyRouteInventoryExample />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Inventory request failed');
});

test('formats HTTP and network errors with caller-provided copy', async () => {
  const fetch = vi.fn().mockResolvedValueOnce(new Response(null, { status: 503 }));
  const errorMessage = vi.fn((status?: number) => (status === undefined ? 'Network copy' : `HTTP copy ${status}`));
  vi.stubGlobal('fetch', fetch);
  render(<LazyRouteInventoryExample errorMessage={errorMessage} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('HTTP copy 503');
  expect(errorMessage).toHaveBeenCalledWith(503);

  cleanup();
  fetch.mockRejectedValueOnce(new Error('offline'));
  render(<LazyRouteInventoryExample errorMessage={errorMessage} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Network copy');
  expect(errorMessage).toHaveBeenLastCalledWith();
});
