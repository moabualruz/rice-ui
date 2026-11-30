import { ThemeProvider } from '@moabualruz/rice-ui-native';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { PagedQueryScreen, queryClient, resetPagedQueryPoller } from './PagedQueryScreen';

afterEach(() => {
  cleanup();
  queryClient.clear();
  resetPagedQueryPoller();
  jest.clearAllTimers();
});

test('the native playground shows only the first API page until the person requests more', async () => {
  await render(
    <ThemeProvider theme="observatory" mode="dark">
      <PagedQueryScreen />
    </ThemeProvider>,
  );
  expect(screen.getByText('Paged query demo')).toBeOnTheScreen();
  expect(await screen.findByText('Loaded 50 rows from 1 retained pages')).toBeOnTheScreen();
  expect(screen.getByText(/^Synthetic inventory row 1(?: refreshed by poll \d+)?, ready$/)).toBeOnTheScreen();
  await waitFor(() => expect(queryClient.getQueryData(['paged-demo-poll', 'synthetic-user'])).toEqual(expect.any(Number)));
  await waitFor(() => {
    const activePageQuery = queryClient
      .getQueryCache()
      .findAll({ queryKey: ['rice-page', 'synthetic-inventory'] })
      .find((query) => query.getObserversCount() > 0);
    const pageData = activePageQuery?.state.data as { pages: { items: unknown[] }[] } | undefined;
    expect(pageData?.pages).toHaveLength(1);
    expect(pageData?.pages.flatMap((page) => page.items)).toHaveLength(50);
  });
  expect(screen.queryByText('Synthetic inventory row 2, pending')).toBeNull();
  expect(screen.getByRole('button', { name: 'Load more' })).toBeOnTheScreen();
});

test('the native demo refreshes mutations, clears revoked data and isolates a replacement session', async () => {
  await render(
    <ThemeProvider theme="observatory" mode="dark">
      <PagedQueryScreen />
    </ThemeProvider>,
  );
  expect(screen.getByTestId('paged-poll-status')).toHaveTextContent('Polling inventory every 500 ms');
  // Apply a poll before mutating so the test covers the row labels seen once polling is active.
  expect(await screen.findByText(/^Synthetic inventory row 1 refreshed by poll \d+, ready$/, {}, { timeout: 3_000 })).toBeOnTheScreen();

  await fireEvent.press(screen.getByRole('button', { name: 'Create item' }));
  expect(await screen.findByText(/^New synthetic inventory row 2001 refreshed by poll \d+, ready$/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Update first item' }));
  expect(await screen.findByText(/^New synthetic inventory row 2001 updated refreshed by poll \d+, ready$/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Delete first item' }));
  await waitFor(() => expect(screen.queryByText(/^New synthetic inventory row 2001\b/)).toBeNull());

  expect(await screen.findByText(/Synthetic inventory row 1 refreshed by poll \d+, ready/, {}, { timeout: 3_000 })).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Revoke session' }));
  await waitFor(() => expect(screen.getByTestId('paged-session')).toHaveTextContent('synthetic-user: revoked'));
  expect(screen.getByText('Loaded 0 rows from 0 retained pages')).toBeOnTheScreen();
  expect(screen.queryByText('All results loaded')).toBeNull();

  await fireEvent.press(screen.getByRole('button', { name: 'Switch session' }));
  expect(await screen.findByText(/^synthetic-user-2 inventory row 1(?: refreshed by poll \d+)?, ready$/)).toBeOnTheScreen();
  expect(await screen.findByText(/synthetic-user-2 inventory row 1 refreshed by poll \d+, ready/, {}, { timeout: 3_000 })).toBeOnTheScreen();
});
