import type { PageWindow } from '../dataView.js';

// The Pagination contract: the one props type the web (packages/web/src/data/Pagination.tsx) and native
// (packages/native/src/data/Pagination.tsx) renderers both take, and its English copy defaults. A renderer may
// not add, drop or retype a prop; `npm run check:manifest` fails when either renderer stops taking exactly this
// type (docs/STANDARD.md).

export type PaginationLabels = { name: string; previous: string; next: string };
export const defaultPaginationLabels: PaginationLabels = { name: 'Pagination', previous: 'Previous page', next: 'Next page' };

export type PaginationProps = {
  /** From pageWindow in @moabualruz/rice-ui-core/data. */
  window: Pick<PageWindow, 'text' | 'hasPrevious' | 'hasNext'>;
  onPrevious: () => void;
  onNext: () => void;
  /** True while a page is loading: both buttons wait. */
  isLoading?: boolean;
  labels?: Partial<PaginationLabels>;
};
