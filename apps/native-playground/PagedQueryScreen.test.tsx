import { ThemeProvider } from '@moabualruz/rice-ui-native';
import { cleanup, render, screen } from '@testing-library/react-native';

import { PagedQueryScreen, queryClient } from './PagedQueryScreen';

afterEach(() => {
  cleanup();
  queryClient.clear();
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
  expect(screen.getByText('Synthetic inventory row 1, ready')).toBeOnTheScreen();
  expect(screen.queryByText('Synthetic inventory row 2, pending')).toBeNull();
  expect(screen.getByRole('button', { name: 'Load more' })).toBeOnTheScreen();
});
