import { expect, test } from 'vitest';

import {
  accessibleName,
  defaultDownloadLabels,
  defaultEmptyLabels,
  defaultLoadMoreLabels,
  defaultPartialLabels,
  defaultSearchResultsLabels,
  lineChartSeriesProps,
} from '../contractsEntry.js';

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

test('lineChartSeriesProps keeps the series input and normalizes the deprecated values input to one "Value" series', () => {
  const shared = { label: 'Disk', labels: ['Mon'], series: [{ name: 'used', values: [3] }], yTitle: '%', xTitle: 'day' };
  expect(lineChartSeriesProps(shared)).toBe(shared);
  expect(lineChartSeriesProps({ accessibilityLabel: 'Build time fell', values: [9, 3], labels: ['Mon'], width: 300 })).toEqual({
    label: 'Build time fell',
    labels: ['Mon', '2'],
    series: [{ name: 'Value', values: [9, 3] }],
    yTitle: 'Value',
    xTitle: 'Step',
    summary: '',
    width: 300,
    height: undefined,
  });
  const words = { value: 'Wert', step: 'Schritt' };
  const localized = lineChartSeriesProps({ accessibilityLabel: 'x', values: [1], words });
  expect([localized.series[0]?.name, localized.yTitle, localized.xTitle, localized.words]).toEqual(['Wert', 'Wert', 'Schritt', words]);
});

test('accessibleName reads either spelling and prefers the platform one', () => {
  expect(accessibleName({ 'aria-label': 'Setup' }, 'native')).toBe('Setup');
  expect(accessibleName({ accessibilityLabel: 'Setup' }, 'web')).toBe('Setup');
  expect(accessibleName({ 'aria-label': 'web', accessibilityLabel: 'native' }, 'web')).toBe('web');
  expect(accessibleName({ 'aria-label': 'web', accessibilityLabel: 'native' }, 'native')).toBe('native');
});
