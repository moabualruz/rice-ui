import {
  type ApiError,
  defaultSelectionLabels,
  describeSelection,
  emptyView,
  type SelectionLabels,
  selectionState,
  toggleSelectAll,
  toggleSelection,
  type ViewState,
} from '@moabualruz/rice-ui-core/data';
import { FlashList } from '@shopify/flash-list';
import {
  type ColumnDef,
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  type SortingState,
  sortFn_alphanumeric,
  sortFn_text,
  tableFeatures,
  useTable,
} from '@tanstack/react-table';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, View, type ViewToken } from 'react-native';
import { LoadMore, type LoadMoreLabels } from './data/Pagination.tsx';
import { ErrorState, Skeleton } from './data/states.tsx';
import { useTheme } from './theme.tsx';

// Accessibility decisions (ticket rice-ui-v1/01 defects, verified with TalkBack and VoiceOver in the playground):
// - Android: row and column are part of each body cell's accessibility label (see cellLabel). TalkBack speaks "Row 2. Column 1"
//   on its own only for a focused node with CollectionItemInfo inside a grid-role scroll view that has CollectionInfo, and in
//   React Native 0.86.3 the only prop that sets CollectionInfo, accessibilityCollection, is read by ReactScrollViewAccessibilityDelegate,
//   which also requires an itemCount and a collection item with itemIndex on every direct child of the scroll content (the
//   FlatList contract). On a FlashList that crashed the app on the first scroll event (NoSuchKeyException itemCount, then a
//   Fabric removeViewAt failure), so no collection is declared and the words are in the cell label, with no native module. The header cells keep only the heading
//   flag of accessibilityCollectionItem, which is what makes TalkBack speak "Heading" for them.
// - Sort state: neither platform has a sort trait, so a sorted header exposes it as its accessibility value
//   ("sorted ascending") and the change is announced once through AccessibilityInfo.
// - FlashList keeps recycled and pre-rendered rows mounted. Rows outside the viewable range, with one row of
//   margin on each side so the screen reader can still move on and scroll the list, are hidden from
//   assistive technology; otherwise VoiceOver reaches off-screen rows before the visible ones.

// DataTable is the native table: the same TanStack Table v9 model the web DataTable uses (columns, sorting)
// rendered as a FlashList. Rows use the ARIA table roles React Native maps to the platform accessibility
// APIs; header cells are buttons that sort and announce the sort direction through accessibilityState.

export const dataTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text },
});

export const columnHelper = <T extends object>() => createColumnHelper<typeof dataTableFeatures, T>();
export type DataTableColumns<T extends object> = ColumnDef<typeof dataTableFeatures, T>[];

export type DataTableLabels = {
  sortHint: string;
  ascending: string;
  descending: string;
  // announceSorted is spoken after a header press; unsorted when the sort was cleared.
  announceSorted: (column: string, direction: string) => string;
  announceUnsorted: string;
  // row and column are spoken on Android cells: the first cell of a row says its row (the header is row 1) and its column, the others only their column.
  row: (n: number) => string;
  column: (n: number) => string;
};

export const defaultDataTableLabels: DataTableLabels = {
  sortHint: 'Sorts the table by this column',
  ascending: 'sorted ascending',
  descending: 'sorted descending',
  announceSorted: (column, direction) => `Sorted by ${column}, ${direction}`,
  announceUnsorted: 'Sorting cleared',
  row: (n) => `row ${n}`,
  column: (n) => `column ${n}`,
};

export type DataTableProps<T extends object> = {
  accessibilityLabel: string;
  // emptyLabel is shown when there are no rows; the English default is replaced by the product's own words.
  emptyLabel?: string;
  data: T[];
  columns: DataTableColumns<T>;
  getRowId: (row: T) => string;
  initialSorting?: SortingState;
  // labels replaces the English words spoken for the sort state; products pass their own translations.
  labels?: Partial<DataTableLabels>;
  testID?: string;
  /** The state a person set (sort, hidden and ordered columns, density), controlled; it serializes to JSON like the web table's. */
  view?: ViewState;
  defaultView?: ViewState;
  onViewChange?: (view: ViewState) => void;
  /** multiple adds a checkbox to every row and a select-all box to the header. */
  selectionMode?: 'none' | 'multiple';
  selectedIds?: ReadonlySet<string>;
  onSelectionChange?: (ids: Set<string>) => void;
  selectionLabels?: Partial<SelectionLabels & { selectAll: string; selectRow: (label: string) => string }>;
  /** The words that name a row to a screen reader ("Select build"); defaults to the row id. */
  getRowLabel?: (row: T) => string;
  /** Pull to refresh: the list shows the platform refresh control while `refreshing` is true. */
  onRefresh?: () => void;
  refreshing?: boolean;
  /** Load more: asked for near the end of the list, and offered as a button in the footer so a screen reader user does not need to reach the end. */
  onLoadMore?: () => void;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  /** False keeps the footer button as the only way to load more (no asking at the end of the list). Defaults to true. */
  autoLoadMore?: boolean;
  loadMoreError?: string;
  loadMoreLabels?: Partial<LoadMoreLabels>;
  isLoading?: boolean;
  error?: ApiError;
  onRetry?: () => void;
};

const noSorting: SortingState = [];
const viewability = { itemVisiblePercentThreshold: 1 };

// Android-only prop that React Native forwards but its TypeScript types do not declare.
const headingItem = (columnIndex: number) => ({ accessibilityCollectionItem: { rowIndex: 0, rowSpan: 1, columnIndex, columnSpan: 1, heading: true } }) as Record<string, unknown>;

// cellLabel: the text of a cell with its position, in the words of the labels prop.
export const cellLabel = (text: string, row: number, column: number, words: Pick<DataTableLabels, 'row' | 'column'>) =>
  column === 0 ? `${text}, ${words.row(row)}, ${words.column(1)}` : `${text}, ${words.column(column + 1)}`;

// On Android the cell is the focus stop and carries its position; elsewhere it stays a plain container around its text.
const cellProps = (text: string, row: number, column: number, words: DataTableLabels) =>
  Platform.OS === 'android' ? { accessible: true, accessibilityLabel: cellLabel(text, row, column, words) } : {};

const defaultSelectWords = { selectAll: 'Select all', selectRow: (label: string) => `Select ${label}` };

export function DataTable<T extends object>({
  data,
  columns,
  getRowId,
  initialSorting = noSorting,
  accessibilityLabel,
  emptyLabel = 'No rows',
  labels,
  testID,
  view: controlled,
  defaultView,
  onViewChange,
  selectionMode = 'none',
  selectedIds,
  onSelectionChange,
  selectionLabels,
  getRowLabel,
  onRefresh,
  refreshing,
  onLoadMore,
  hasMore = false,
  isLoadingMore,
  autoLoadMore = true,
  loadMoreError,
  loadMoreLabels,
  isLoading,
  error,
  onRetry,
}: DataTableProps<T>) {
  const t = useTheme();
  const words: DataTableLabels = { ...defaultDataTableLabels, ...labels };
  const [own, setOwn] = useState<ViewState>(() => defaultView ?? { ...emptyView(), sort: initialSorting.map(({ id, desc }) => ({ id, desc })) });
  const view = controlled ?? own;
  const commit = (next: ViewState) => {
    setOwn(next);
    onViewChange?.(next);
  };
  const sorting: SortingState = useMemo(() => view.sort.map(({ id, desc }) => ({ id, desc })), [view.sort]);
  const table = useTable({
    features: dataTableFeatures,
    columns,
    data,
    getRowId,
    state: { sorting },
    onSortingChange: (updater) => {
      const next = typeof updater === 'function' ? updater(sorting) : updater;
      commit({ ...view, sort: next.map(({ id, desc }) => ({ id, desc })) });
    },
  });
  const allHeaders = table.getHeaderGroups().flatMap((g) => g.headers);
  const headers = useMemo(() => {
    const byId = new Map(allHeaders.map((h) => [h.column.id, h]));
    const order = view.columns.order.filter((id) => byId.has(id));
    const rest = allHeaders.map((h) => h.column.id).filter((id) => !order.includes(id));
    return [...order, ...rest].filter((id) => !view.columns.hidden.includes(id)).map((id) => byId.get(id) as (typeof allHeaders)[number]);
  }, [allHeaders, view.columns.order, view.columns.hidden]);
  const rows = table.getRowModel().rows;
  const minRow = view.density === 'compact' ? 36 : 44;

  const [ownSelected, setOwnSelected] = useState<ReadonlySet<string>>(new Set());
  const selected = selectedIds ?? ownSelected;
  const selecting = selectionMode === 'multiple';
  const rowIds = rows.map((r) => r.id);
  const picked = selectionState(selected, rowIds);
  const select = (next: Set<string>) => {
    setOwnSelected(next);
    onSelectionChange?.(next);
  };
  const sel = { ...defaultSelectWords, ...selectionLabels };
  const summaryWords: SelectionLabels = { ...defaultSelectionLabels, ...selectionLabels };
  const headerLabel = (id: string) => {
    const header = headers.find((h) => h.column.id === id);
    return String(header?.column.columnDef.header ?? id);
  };

  // The first and last viewable row index; null until FlashList reports, so nothing is hidden before that.
  const [range, setRange] = useState<{ first: number; last: number } | null>(null);
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const indexes = viewableItems.map((v) => v.index).filter((n): n is number => typeof n === 'number');
    if (indexes.length === 0) return;
    const next = { first: Math.min(...indexes), last: Math.max(...indexes) };
    setRange((prev) => (prev && prev.first === next.first && prev.last === next.last ? prev : next));
  }, []);

  // Announce a sort change once (not the initial state). The words and the header names are read through a ref, so only
  // a sort change, not a change of labels or columns, triggers the announcement.
  const spoken = useRef({ words, headerLabel });
  spoken.current = { words, headerLabel };
  const announced = useRef(sorting);
  useEffect(() => {
    if (announced.current === sorting) return;
    announced.current = sorting;
    const { words: w, headerLabel: name } = spoken.current;
    const active = sorting[0];
    AccessibilityInfo.announceForAccessibility(active ? w.announceSorted(name(active.id), active.desc ? w.descending : w.ascending) : w.announceUnsorted);
  }, [sorting]);

  return (
    <View role="table" accessibilityLabel={accessibilityLabel} style={styles.fill} testID={testID}>
      {selecting ? (
        <Text role="status" accessibilityLiveRegion="polite" testID="selection-summary" style={{ color: t.fg2, fontSize: t.fs1, padding: t.sp4 }}>
          {describeSelection(selected.size, rows.length, hasMore, summaryWords)}
        </Text>
      ) : null}
      <View role="row" style={[styles.row, { borderBottomColor: t.borderStrong, borderBottomWidth: 1 }]}>
        {selecting ? (
          <Pressable
            role="checkbox"
            testID="select-all"
            accessibilityLabel={sel.selectAll}
            accessibilityState={{ checked: picked === 'all' ? true : picked === 'some' ? 'mixed' : false }}
            onPress={() => select(toggleSelectAll(selected, rowIds))}
            style={[styles.check, { minHeight: 44 }]}
          >
            <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ color: t.fg, fontSize: t.fs3 }}>
              {picked === 'all' ? '☑' : picked === 'some' ? '▣' : '☐'}
            </Text>
          </Pressable>
        ) : null}
        {headers.map((header, column) => {
          const dir = header.column.getIsSorted();
          const label = String(header.column.columnDef.header ?? header.column.id);
          const sortable = header.column.getCanSort();
          return (
            <Pressable
              key={header.id}
              role="columnheader"
              accessibilityRole={sortable ? 'button' : undefined}
              accessibilityLabel={label}
              accessibilityHint={sortable ? words.sortHint : undefined}
              accessibilityState={{ disabled: !sortable }}
              accessibilityValue={dir ? { text: dir === 'asc' ? words.ascending : words.descending } : undefined}
              aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none'}
              disabled={!sortable}
              onPress={header.column.getToggleSortingHandler()}
              style={[styles.cell, { padding: t.sp4, minHeight: minRow, justifyContent: 'center' }]}
              // heading: TalkBack speaks "Heading" for a node whose collection item info says so (nothing else of it is spoken without a collection)
              {...headingItem(column)}
            >
              <Text style={{ color: t.fg3, fontSize: t.fs1, fontWeight: '600', textTransform: 'uppercase' }}>
                {label}
                {dir ? (dir === 'asc' ? ' ▲' : ' ▼') : ''}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <FlashList
        testID="data-list-scroll"
        data={rows}
        keyExtractor={(row) => row.id}
        extraData={{ sorting, range, selected, selecting, headers: headers.map((h) => h.column.id).join(), minRow }}
        refreshing={onRefresh ? !!refreshing : undefined}
        onRefresh={onRefresh}
        onEndReached={() => {
          if (autoLoadMore && onLoadMore && hasMore && !isLoadingMore && !loadMoreError) onLoadMore();
        }}
        onEndReachedThreshold={0.5}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewability}
        renderItem={({ item: row, index }) => {
          const hidden = range !== null && (index < range.first - 1 || index > range.last + 1);
          return (
            <View
              role="row"
              accessibilityElementsHidden={hidden}
              importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
              style={[styles.row, { borderBottomColor: t.border, borderBottomWidth: 1 }]}
            >
              {selecting ? (
                <Pressable
                  role="checkbox"
                  testID={`select-${row.id}`}
                  accessibilityLabel={sel.selectRow(getRowLabel ? getRowLabel(row.original) : row.id)}
                  accessibilityState={{ checked: selected.has(row.id) }}
                  onPress={() => select(toggleSelection(selected, row.id))}
                  style={[styles.check, { minHeight: minRow }]}
                >
                  <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ color: t.fg, fontSize: t.fs3 }}>
                    {selected.has(row.id) ? '☑' : '☐'}
                  </Text>
                </Pressable>
              ) : null}
              {headers.map((header, column) => {
                const cell = row.getAllCells().find((c) => c.column.id === header.column.id);
                const text = String(cell?.getValue() ?? '');
                return (
                  <View
                    key={`${row.id}:${header.column.id}`}
                    role="cell"
                    style={[styles.cell, { padding: t.sp4, minHeight: minRow }]}
                    {...cellProps(text, index + 2, column, words)}
                  >
                    <Text style={{ color: t.fg, fontSize: t.fs2 }}>{text}</Text>
                  </View>
                );
              })}
            </View>
          );
        }}
        ListEmptyComponent={
          isLoading ? (
            <Skeleton />
          ) : error ? (
            <ErrorState error={error} onRetry={onRetry} />
          ) : (
            <Text style={{ color: t.fg3, padding: t.sp8, textAlign: 'center' }}>{emptyLabel}</Text>
          )
        }
        ListFooterComponent={
          onLoadMore && rows.length > 0 ? <LoadMore hasMore={hasMore} isLoading={isLoadingMore} onLoadMore={onLoadMore} error={loadMoreError} labels={loadMoreLabels} /> : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row' },
  cell: { flex: 1 },
  check: { width: 44, alignItems: 'center', justifyContent: 'center' },
});
