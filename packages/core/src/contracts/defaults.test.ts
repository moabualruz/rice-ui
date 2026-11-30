import { expect, test } from 'vitest';

import { defaultDownloadLabels, defaultEmptyLabels, defaultLoadMoreLabels, defaultPartialLabels, defaultSearchResultsLabels } from '../contractsEntry.js';

// The English copy defaults the contracts carry for both renderers (docs/STANDARD.md, docs/i18n.md).
test('the data state contracts carry their English words', () => {
  expect(defaultPartialLabels).toEqual({ title: 'Partial results' });
  expect(defaultEmptyLabels.clearFilters).toBe('Clear filters');
  expect(defaultDownloadLabels).toEqual({ preparing: 'Preparing', failed: 'The export failed' });
  expect(defaultLoadMoreLabels).toEqual({ loadMore: 'Load more', loading: 'Loading', allLoaded: 'All results loaded', retry: 'Try again' });
});

test('the SearchResults scope words name what was searched', () => {
  expect(defaultSearchResultsLabels.scope('Project Alpha')).toBe('Searched in Project Alpha');
});
