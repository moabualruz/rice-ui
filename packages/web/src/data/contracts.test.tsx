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
import { render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { expect, expectTypeOf, test } from 'vitest';

import type { LoadMore } from './Pagination';
import { SearchResults } from './SearchResults';
import type { CountText, DownloadAction, EmptyState, ErrorState, PartialBanner, RedactedValue } from './states';

// The web data renderers take exactly their shared contract props (docs/STANDARD.md); tsc fails on drift.
test('the data renderers take exactly the shared contract props', () => {
  expectTypeOf<ComponentProps<typeof ErrorState>>().toEqualTypeOf<ErrorStateProps>();
  expectTypeOf<ComponentProps<typeof PartialBanner>>().toEqualTypeOf<PartialBannerProps>();
  expectTypeOf<ComponentProps<typeof CountText>>().toEqualTypeOf<CountTextProps>();
  expectTypeOf<ComponentProps<typeof RedactedValue>>().toEqualTypeOf<RedactedValueProps>();
  expectTypeOf<ComponentProps<typeof EmptyState>>().toEqualTypeOf<EmptyStateProps>();
  expectTypeOf<ComponentProps<typeof DownloadAction>>().toEqualTypeOf<DownloadActionProps>();
  expectTypeOf<ComponentProps<typeof LoadMore>>().toEqualTypeOf<LoadMoreProps>();
  expectTypeOf<ComponentProps<typeof SearchResults>>().toEqualTypeOf<SearchResultsProps>();
});

test('SearchResults also takes the native accessibilityLabel spelling as its region name', () => {
  render(<SearchResults accessibilityLabel="Search results" results={[]} scope="Project Alpha" total={{ state: 'unavailable' }} />);
  expect(screen.getByRole('region', { name: 'Search results' })).toBeInTheDocument();
});
