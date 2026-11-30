import type { ReactNode } from 'react';

// The EmptyState contract: the one props type the web (packages/web/src/data/states.tsx) and native
// (packages/native/src/data/states.tsx) renderers both take, and its English copy defaults (docs/STANDARD.md).

export type EmptyLabels = { filteredTitle: string; filteredBody: string; clearFilters: string };
export const defaultEmptyLabels: EmptyLabels = {
  filteredTitle: 'Nothing matches these filters',
  filteredBody: 'Change or clear the filters to see more.',
  clearFilters: 'Clear filters',
};

export type EmptyStateProps = {
  title: string;
  /** The body. Native wraps a string in its body text; another node renders as given. */
  children?: ReactNode;
  /** True when the list is empty because of the filters, not because nothing exists: the wording and the Clear action change. */
  filtered?: boolean;
  onClearFilters?: () => void;
  action?: ReactNode;
  labels?: Partial<EmptyLabels>;
};
