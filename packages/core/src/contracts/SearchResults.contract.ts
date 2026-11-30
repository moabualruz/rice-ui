import type { ReactNode } from 'react';

import type { Count } from '../dataView.js';
import type { Coverage, CoverageLabels } from '../listStates.js';
import type { PartialLabels } from './PartialBanner.contract.js';

// The SearchResults contract: the one props type the web (packages/web/src/data/SearchResults.tsx) and native
// (packages/native/src/data/SearchResults.tsx) renderers both take, and its English copy defaults (docs/STANDARD.md).

export type SearchResult = {
  id: string;
  title: string;
  href?: string;
  /** Native wraps a string in its snippet text; another node renders as given. */
  snippet?: ReactNode;
  source: string;
  scope?: string;
};

export type SearchResultsLabels = {
  scope: (scope: string) => string;
  results: string;
  source: string;
  noneTitle: string;
  nonePartialTitle: string;
  nonePartialBody: string;
};
export const defaultSearchResultsLabels: SearchResultsLabels = {
  scope: (scope) => `Searched in ${scope}`,
  results: 'results',
  source: 'Source',
  noneTitle: 'No results',
  nonePartialTitle: 'No results in the sources that answered',
  nonePartialBody: 'Some sources did not answer, so a result may exist there.',
};

/** Names the results region, for example "Search results": `aria-label` (the web spelling) or `accessibilityLabel` (the native spelling). */
export type SearchResultsName = { 'aria-label': string; accessibilityLabel?: string } | { 'aria-label'?: string; accessibilityLabel: string };

export type SearchResultsProps = SearchResultsName & {
  results: SearchResult[];
  /** What was searched, in the product's words ("Project Alpha, all branches"). */
  scope: string;
  /** The number of matches, when the owner could count; unavailable otherwise. */
  total: Count;
  coverage?: Coverage;
  labels?: Partial<SearchResultsLabels & PartialLabels & CoverageLabels>;
};
