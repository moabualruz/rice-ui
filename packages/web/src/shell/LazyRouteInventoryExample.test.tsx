import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import LazyRouteInventoryExample from './LazyRouteInventoryExample';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('renders route-scoped inventory without a separate API service', () => {
  const fetch = vi.fn();
  vi.stubGlobal('fetch', fetch);
  render(<LazyRouteInventoryExample />);
  expect(screen.getByRole('heading', { name: 'Inventory route' })).toBeInTheDocument();
  expect(screen.getByText('Deferred asset')).toBeInTheDocument();
  expect(fetch).not.toHaveBeenCalled();
});
