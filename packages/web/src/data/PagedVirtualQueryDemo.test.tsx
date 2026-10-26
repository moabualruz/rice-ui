import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { PagedVirtualQueryDemo, pagedDemoQueryClient, resetPagedVirtualQueryPoller } from './PagedVirtualQueryDemo';
import { mockVirtualListDimensions } from './VirtualList.test-utils';

const labels = {
  filter: 'Filter assets',
  listLabel: 'Synthetic paged asset inventory',
  create: 'Create asset',
  update: 'Update first asset',
  delete: 'Delete first asset',
  revoke: 'Revoke session',
  switchSession: 'Switch session',
  polling: 'Polling assets every 500 ms',
  refreshSse: 'Refresh assets by SSE',
  sessionState: (principal: string, state: string) => `${principal}: ${state}`,
  summary: (rowCount: number, pageCount: number) => `${rowCount} rows from ${pageCount} retained pages`,
};

beforeEach(() => {
  pagedDemoQueryClient.clear();
  resetPagedVirtualQueryPoller();
  mockVirtualListDimensions('paged-virtual-list');
});
afterEach(() => {
  cleanup();
  pagedDemoQueryClient.clear();
  resetPagedVirtualQueryPoller();
  vi.restoreAllMocks();
});

test('the web demo debounces filter changes before replacing the page results', async () => {
  render(<PagedVirtualQueryDemo labels={labels} initialRect={{ width: 0, height: 360 }} />);
  expect(await screen.findByText('Synthetic asset 1')).toBeInTheDocument();

  fireEvent.change(screen.getByRole('textbox', { name: labels.filter }), { target: { value: 'No matching assets' } });
  expect(screen.getByText('Synthetic asset 1')).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByText('Synthetic asset 1')).not.toBeInTheDocument());
});

test('the web demo invalidates cached pages when an SSE asset event arrives', async () => {
  render(<PagedVirtualQueryDemo labels={labels} initialRect={{ width: 0, height: 360 }} />);
  expect(await screen.findByText('Synthetic asset 1')).toBeInTheDocument();
  const refresh = await screen.findByRole('button', { name: labels.refreshSse });
  await waitFor(() => expect(refresh).toBeEnabled());

  fireEvent.click(refresh);
  expect(await screen.findByText(/Synthetic asset 1 refreshed by SSE 1/)).toBeInTheDocument();
});

test('the web demo reflects mutations, poll invalidation, revocation and session replacement', async () => {
  render(<PagedVirtualQueryDemo labels={labels} initialRect={{ width: 0, height: 360 }} />);
  expect(await screen.findByText('Synthetic asset 1')).toBeInTheDocument();
  await waitFor(() => expect(pagedDemoQueryClient.getQueryData(['paged-demo-poll', 'storybook-user'])).toEqual(expect.any(Number)));
  await waitFor(() => {
    const activePageQuery = pagedDemoQueryClient
      .getQueryCache()
      .findAll({ queryKey: ['rice-page', 'storybook-assets'] })
      .find((query) => query.getObserversCount() > 0);
    const pageData = activePageQuery?.state.data as { pages: { items: unknown[] }[] } | undefined;
    expect(pageData?.pages).toHaveLength(1);
    expect(pageData?.pages.flatMap((page) => page.items)).toHaveLength(100);
  });

  fireEvent.click(screen.getByRole('button', { name: labels.create }));
  expect(await screen.findByText('New synthetic asset 501')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: labels.update }));
  expect(await screen.findByText('New synthetic asset 501 updated')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: labels.delete }));
  await waitFor(() => expect(screen.queryByText('New synthetic asset 501 updated')).not.toBeInTheDocument());

  expect(screen.getByText(labels.polling)).toBeInTheDocument();
  expect(await screen.findByText(/Synthetic asset 1 refreshed by poll \d+/, {}, { timeout: 3_000 })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: labels.revoke }));
  expect(await screen.findByText('storybook-user: revoked')).toBeInTheDocument();
  await waitFor(() => expect(screen.getByText('0 rows from 0 retained pages')).toBeInTheDocument());
  expect(screen.queryByText('All results loaded')).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: labels.switchSession }));
  expect(await screen.findByText('storybook-user-2 asset 1')).toBeInTheDocument();
  expect(await screen.findByText(/storybook-user-2 asset 1 refreshed by poll \d+/, {}, { timeout: 3_000 })).toBeInTheDocument();
});
