import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import LazyRouteInventoryExample from './LazyRouteInventoryExample';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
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
  expect(errorMessage).toHaveBeenCalledWith(undefined);
});
