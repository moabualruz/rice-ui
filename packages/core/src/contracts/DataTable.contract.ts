import type {
  ColumnDef,
  columnFilteringFeature,
  columnVisibilityFeature,
  createFilteredRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  RowData,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_text,
} from '@tanstack/react-table';
import type { ReactNode } from 'react';

import type { SelectionLabels, SortEntry, ViewState } from '../dataView.js';
import type { ApiError, Coverage } from '../listStates.js';
import type { FreshnessInput } from '../status.js';

// The DataTable contract: the one props type the web (packages/web/src/aria/DataTable.tsx, a React Aria grid) and native
// (packages/native/src/DataTable.tsx, a FlashList) renderers both take, and its English copy defaults (docs/STANDARD.md).
// Columns are TanStack Table v9 column definitions over one feature set, so a product writes its columns once with
// `columnHelper` and both platforms read them. The TanStack import is type only: @tanstack/react-table is an optional peer
// of core and a runtime dependency of both renderer packages.

/** The TanStack Table features both renderers build their table with: sorting, an opt-in global text filter and column hiding flags (enableHiding). */
export type DataTableFeatures = {
  rowSortingFeature: typeof rowSortingFeature;
  columnFilteringFeature: typeof columnFilteringFeature;
  columnVisibilityFeature: typeof columnVisibilityFeature;
  globalFilteringFeature: typeof globalFilteringFeature;
  sortedRowModel: ReturnType<typeof createSortedRowModel>;
  filteredRowModel: ReturnType<typeof createFilteredRowModel>;
  sortFns: { alphanumeric: typeof sortFn_alphanumeric; text: typeof sortFn_text };
  filterFns: { includesString: typeof filterFn_includesString };
};

export type DataTableColumns<T extends RowData> = ColumnDef<DataTableFeatures, T>[];

/** Words of the table. A template takes `{name}` placeholders (formatMessage in @moabualruz/rice-ui-core/i18n). */
export type DataTableLabels = {
  /** The name of the loading placeholder. */
  loading: string;
  /** The polite status while the rows are fetched again. */
  refreshing: string;
  /** Shown when there are no rows and the `empty` prop is not given. */
  empty: string;
  /** Shown when the search matches no row. */
  filteredEmpty: string;
  /** The polite status while a search narrows the rows; `{matching}` and `{total}`. */
  matching: string;
  /** Native: the hint of a sortable header. */
  sortHint: string;
  ascending: string;
  descending: string;
  /** Native: spoken after a sort; `{column}` and `{direction}`. */
  announceSorted: string;
  /** Native: spoken when the sort was cleared. */
  announceUnsorted: string;
  /** Native, Android: the row position in a cell label; `{n}` (the header is row 1). */
  row: string;
  /** Native, Android: the column position in a cell label; `{n}`. */
  column: string;
  /** Native: the select-all box. */
  selectAll: string;
  /** Web: the name of the selection column in single selection (shown to assistive technology only). */
  selection: string;
  /** Native: a row box; `{label}` is getRowLabel of the row, or its id. */
  selectRow: string;
  /** Shown in place of the rows when `restricted` is true. */
  restricted: string;
  /** The header of the row actions column. */
  actions: string;
  /** The name of the column toggles group. */
  columns: string;
};

export const defaultDataTableLabels: DataTableLabels = {
  loading: 'Loading rows',
  refreshing: 'Refreshing',
  empty: 'No rows',
  filteredEmpty: 'No rows match the search',
  matching: '{matching} of {total} rows match',
  sortHint: 'Sorts the table by this column',
  ascending: 'sorted ascending',
  descending: 'sorted descending',
  announceSorted: 'Sorted by {column}, {direction}',
  announceUnsorted: 'Sorting cleared',
  row: 'row {n}',
  column: 'column {n}',
  selectAll: 'Select all',
  selection: 'Selection',
  selectRow: 'Select {label}',
  restricted: 'You do not have access to these rows',
  actions: 'Actions',
  columns: 'Columns',
};

/** The words of the load more footer. */
export type DataTableLoadMoreLabels = { loadMore: string; loading: string; allLoaded: string; retry: string };

/**
 * table: rows and columns. cards: one card per row (the first column as its title, the others as label and value lines),
 * for narrow screens. auto: cards below 600 pixels of width (the window on native, the viewport on web), a table above.
 */
export type DataTableLayout = 'table' | 'cards' | 'auto';

/** An action on one row. A denied action stays visible and disabled, and its reason is shown and named to assistive technology. */
export type DataTableRowAction = {
  id: string;
  label: string;
  onPress: () => void;
  /** Why the person may not run it, in the product's words; the action is then disabled. */
  deniedReason?: string;
};

/** The freshness line above the rows: FreshnessBadge input (now defaults to the render time). */
export type DataTableFreshness = Omit<FreshnessInput, 'now'> & { now?: Date | number };

/** Page `index` (zero based) of `size` rows. */
export type DataTablePage = { index: number; size: number };

export type DataTableProps<T extends RowData> = {
  /** Names the table for assistive technology; required. */
  'aria-label': string;
  data: T[];
  columns: DataTableColumns<T>;
  /** A stable identity per row: selection, reveal and recycled native rows are keyed by it, never by position. */
  getRowId: (row: T) => string;
  /** The sort the table starts with; ignored when `view` or `defaultView` is given. */
  initialSorting?: SortEntry[];
  /** Shown when there are no rows; defaults to labels.empty. Native renders a string as text and any other node as is. */
  empty?: ReactNode;
  /** The state a person set (sort, search, column order, hidden columns, widths, density), controlled. */
  view?: ViewState;
  /** The state to start from when the table keeps its own. */
  defaultView?: ViewState;
  onViewChange?: (view: ViewState) => void;
  /**
   * local: the table sorts the rows, and filters them by `view.search` over the columns that set
   * `enableGlobalFilter: true` (no column is searched unless it opts in). remote: the owner already sorted and filtered
   * `data`; the table only shows the sort. Defaults to local.
   */
  processing?: 'local' | 'remote';
  /** single selects one row; multiple adds a box to every row and a select-all box to the header. */
  selectionMode?: 'none' | 'single' | 'multiple';
  selectedIds?: ReadonlySet<string>;
  onSelectionChange?: (ids: Set<string>) => void;
  /** Native: the words of the selection summary. Web ignores it (React Aria names its own boxes). */
  selectionLabels?: Partial<SelectionLabels>;
  /** Native: the words that name a row box to a screen reader; defaults to the row id. Web ignores it. */
  getRowLabel?: (row: T) => string;
  /** Opens a row: Enter or a press on web, a press on the row's first cell on native. */
  onRowAction?: (id: string) => void;
  /** Scrolls a row into view, for example the row of an error; a new `seq` repeats the request for the same row. */
  reveal?: { id: string; seq: number } | null;
  /** Defaults to table. Web ignores cards while `virtualized`. An overflowing web table region joins the tab order even after switching from cards. */
  layout?: DataTableLayout;
  /** Web: each column gets a resize handle; the widths go into the view. Native ignores it. */
  isResizable?: boolean;
  /** Web: a fixed height in pixels; the rows scroll inside the table. Required for `virtualized`. Native fills its parent. */
  height?: number;
  /** Web: renders a window of rows. Only cells with multiple actions or an explanation need height measurement. Native always recycles rows (FlashList). */
  virtualized?: boolean;
  isLoading?: boolean;
  /** True while the rows are fetched again: web keeps the rows and says Refreshing; native shows the pull to refresh spinner. */
  isRefreshing?: boolean;
  /** Native: pull to refresh. Web ignores it. */
  onRefresh?: () => void;
  error?: ApiError;
  onRetry?: () => void;
  /** Asked for near the end of the loaded rows or by the Load more button. Pair it with hasMore.
   * On web, the first new row or the end message receives focus when the focused button disappears on completion. */
  onLoadMore?: () => void;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  /** False keeps the Load more button as the only way to load more. Defaults to true. */
  autoLoadMore?: boolean;
  /** The text of a failed load more. The button then offers a retry. */
  loadMoreError?: string;
  /** The words of the load more footer. */
  loadMoreLabels?: Partial<DataTableLoadMoreLabels>;
  labels?: Partial<DataTableLabels>;
  /** Native: the test id of the root. Web ignores it. */
  testID?: string;
  /** The person may not see these rows: the table shows labels.restricted (or this text) in place of the rows. */
  restricted?: boolean | string;
  /** Part of the sources answered: a PartialBanner above the rows says which part is missing and why. */
  coverage?: Coverage;
  /** A freshness line above the rows (FreshnessBadge). */
  freshness?: DataTableFreshness;
  /** Actions per row, in a trailing Actions column (a line of each card). A denied action is disabled with its reason. */
  rowActions?: (row: T) => DataTableRowAction[];
  /**
   * Shows one page and a Pagination below the rows. Local processing slices the sorted and searched rows; remote shows
   * `data` as the page and needs `totalRows`. A new sort or search asks for page 0 through onPageChange.
   */
  page?: DataTablePage;
  onPageChange?: (index: number) => void;
  /** Remote processing: the number of rows the owner has, for the page count. Unknown when not given. */
  totalRows?: number;
  /** A box per column (all but the first, and not those that set enableHiding: false) that hides or shows it in the view. */
  columnToggles?: boolean;
};
