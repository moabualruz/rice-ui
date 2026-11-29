import type {
  CountTextProps,
  DownloadActionProps,
  EmptyStateProps,
  ErrorStateProps,
  LoadMoreProps,
  PartialBannerProps,
  RedactedValueProps,
  SearchResultsProps,
} from '@moabualruz/rice-ui-core/contracts';
import { render, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import { Text } from 'react-native';

import type { LoadMore } from './Pagination.tsx';
import { SearchResults } from './SearchResults.tsx';
import { type CountText, type DownloadAction, EmptyState, type ErrorState, type PartialBanner, type RedactedValue } from './states.tsx';

// Compile-time: the native data renderers take exactly their shared contract props (docs/STANDARD.md); tsc fails on drift.
type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const sameProps: [
  Equal<ComponentProps<typeof ErrorState>, ErrorStateProps>,
  Equal<ComponentProps<typeof PartialBanner>, PartialBannerProps>,
  Equal<ComponentProps<typeof CountText>, CountTextProps>,
  Equal<ComponentProps<typeof RedactedValue>, RedactedValueProps>,
  Equal<ComponentProps<typeof EmptyState>, EmptyStateProps>,
  Equal<ComponentProps<typeof DownloadAction>, DownloadActionProps>,
  Equal<ComponentProps<typeof LoadMore>, LoadMoreProps>,
  Equal<ComponentProps<typeof SearchResults>, SearchResultsProps>,
] = [true, true, true, true, true, true, true, true];

test('the data renderers take exactly the shared contract props', () => {
  expect(sameProps.every(Boolean)).toBe(true);
});

test('EmptyState renders a node body as given and a string body as text', async () => {
  await render(
    <EmptyState title="No files">
      <Text testID="custom-body">Upload one to start</Text>
    </EmptyState>,
  );
  expect(screen.getByTestId('custom-body')).toBeTruthy();
  await render(<EmptyState title="No files">{''}</EmptyState>);
  expect(screen.getByText('No files')).toBeTruthy();
});

test('SearchResults takes the web aria-label spelling and a node snippet', async () => {
  await render(
    <SearchResults
      aria-label="Search results"
      results={[{ id: 'a', title: 'Alpha', source: 'Index', snippet: <Text testID="custom-snippet">match</Text> }]}
      scope="Project Alpha"
      total={{ state: 'observed', value: 1 }}
    />,
  );
  expect(screen.getByLabelText('Search results')).toBeTruthy();
  expect(screen.getByTestId('custom-snippet')).toBeTruthy();
});

test('a numeric SearchResults snippet is drawn as text', async () => {
  await render(
    <SearchResults
      accessibilityLabel="Search results"
      results={[{ id: 'a', title: 'Alpha', source: 'Index', snippet: 42 }]}
      scope="Project Alpha"
      total={{ state: 'observed', value: 1 }}
    />,
  );
  expect(screen.getByText('42')).toBeTruthy();
});
