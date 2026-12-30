import { type DataTableFeatures, type DataTableLabels, type DataTableProps, type DataTableRowAction, defaultDataTableLabels } from '@moabualruz/rice-ui-core/contracts';
import {
  defaultSelectionLabels,
  describeSelection,
  emptyView,
  localPageIndex,
  pageWindow,
  type SelectionLabels,
  selectionState,
  toggleSelectAll,
  toggleSelection,
  type ViewState,
} from '@moabualruz/rice-ui-core/data';
import { formatMessage, useI18n, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { FlashList, type FlashListRef } from '@shopify/flash-list';
import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createColumnHelper,
  createFilteredRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  type Row,
  type RowData,
  rowSortingFeature,
  type SortingState,
  sortFn_alphanumeric,
  sortFn_text,
  tableFeatures,
  useTable,
} from '@tanstack/react-table';
import { isValidElement, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, Keyboard, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View, type ViewToken } from 'react-native';
import { Button } from './Button.tsx';
import { LoadMore, Pagination } from './data/Pagination.tsx';
import { ErrorState, PartialBanner, Skeleton } from './data/states.tsx';
import { FreshnessBadge } from './status/FreshnessBadge.tsx';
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
// - Recycled rows hold no state of their own: selection, reveal and the row action are keyed by the row id, so recycling
//   never moves a selection or an error to another record.

// DataTable is the native table: the same TanStack Table v9 model the web DataTable uses (columns, sorting, the opt-in
// search) rendered as a FlashList. It takes the shared contract (DataTableProps in @moabualruz/rice-ui-core/contracts) and
// ignores the web-only props (isResizable, height, virtualized). In the table layout rows use the ARIA table roles React
// Native maps to the platform accessibility APIs and header cells are buttons that sort; in the card layout (layout="cards",
// or "auto" on a window under 600 points wide) each row is a card and the sortable columns are a row of sort buttons.

export const dataTableFeatures: DataTableFeatures = tableFeatures({
  rowSortingFeature,
  columnFilteringFeature,
  columnVisibilityFeature,
  globalFilteringFeature,
  sortedRowModel: createSortedRowModel(),
  filteredRowModel: createFilteredRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text },
  filterFns: { includesString: filterFn_includesString },
});

export const columnHelper = <T extends RowData>() => createColumnHelper<DataTableFeatures, T>();

// DataTable takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { DataTableColumns, DataTableLabels, DataTableLayout, DataTableProps } from '@moabualruz/rice-ui-core/contracts';
export { defaultDataTableLabels };

const PHONE_WIDTH = 600;
const noSorting: NonNullable<DataTableProps<RowData>['initialSorting']> = [];
const noop = () => {};
const viewability = { itemVisiblePercentThreshold: 1 };

// Android-only prop that React Native forwards but its TypeScript types do not declare.
const headingItem = (columnIndex: number) => ({ accessibilityCollectionItem: { rowIndex: 0, rowSpan: 1, columnIndex, columnSpan: 1, heading: true } }) as Record<string, unknown>;

// cellLabel: the text of a cell with its position, in the words of the labels prop.
export const cellLabel = (text: string, row: number, column: number, words: Pick<DataTableLabels, 'row' | 'column'>) =>
  column === 0 ? `${text}, ${formatMessage(words.row, { n: row })}, ${formatMessage(words.column, { n: 1 })}` : `${text}, ${formatMessage(words.column, { n: column + 1 })}`;

// On Android the cell is the focus stop and carries its position; elsewhere it stays a plain container around its text.
const cellProps = (text: string, row: number, column: number, words: DataTableLabels) =>
  Platform.OS === 'android' ? { accessible: true, accessibilityLabel: cellLabel(text, row, column, words) } : {};

export function DataTable<T extends RowData>({
  data,
  columns,
  getRowId,
  initialSorting = noSorting,
  empty,
  view: controlled,
  defaultView,
  onViewChange,
  processing = 'local',
  selectionMode = 'none',
  selectedIds,
  onSelectionChange,
  selectionLabels,
  getRowLabel,
  onRowAction,
  reveal,
  layout = 'table',
  isLoading,
  isRefreshing,
  onRefresh,
  error,
  onRetry,
  onLoadMore,
  hasMore = false,
  isLoadingMore,
  autoLoadMore = true,
  loadMoreError,
  loadMoreLabels,
  labels,
  testID,
  restricted,
  coverage,
  freshness,
  rowActions,
  page,
  onPageChange,
  totalRows,
  columnToggles,
  ...rest
}: DataTableProps<T>) {
  const t = useTheme();
  const words = useLabels('dataTable', labels);
  // Inside an I18nProvider the provider's direction mirrors the table; outside one the app default (I18nManager) applies.
  const direction = useI18n().direction ?? 'inherit';
  const { width } = useWindowDimensions();
  const cards = layout === 'cards' || (layout === 'auto' && width < PHONE_WIDTH);
  const [own, setOwn] = useState<ViewState>(() => defaultView ?? { ...emptyView(), sort: initialSorting.map(({ id, desc }) => ({ id, desc })) });
  const view = controlled ?? own;
  const commit = (next: ViewState) => {
    setOwn(next);
    onViewChange?.(next);
  };
  const remote = processing === 'remote';
  const sorting: SortingState = useMemo(() => view.sort.map(({ id, desc }) => ({ id, desc })), [view.sort]);
  const table = useTable({
    features: dataTableFeatures,
    columns,
    data,
    getRowId,
    state: { sorting, globalFilter: view.search },
    manualSorting: remote,
    manualFiltering: remote,
    // Search is opt-in per column: only a column that sets enableGlobalFilter: true is searched.
    getColumnCanGlobalFilter: (column) => (column.columnDef as { enableGlobalFilter?: boolean }).enableGlobalFilter === true,
    onGlobalFilterChange: noop,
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
  const matched = table.getRowModel().rows;
  // A page shows one slice of the sorted and searched rows; remote data is already the page.
  const requestedIndex = page?.index ?? 0;
  // While rows are still to come, a page beyond them is not wrong yet.
  const settled = !isLoading && !error && !restricted && !hasMore;
  const pageIndex = page && !remote && settled ? localPageIndex(requestedIndex, page.size, matched.length) : requestedIndex;
  const rows = page && !remote ? matched.slice(pageIndex * page.size, (pageIndex + 1) * page.size) : matched;
  const minRow = view.density === 'compact' ? 36 : 44;
  const searching = !remote && view.search.trim() !== '' && allHeaders.some((h) => h.column.getCanGlobalFilter());

  const [ownSelected, setOwnSelected] = useState<ReadonlySet<string>>(new Set());
  const selected = selectedIds ?? ownSelected;
  const selecting = selectionMode !== 'none';
  const rowIds = rows.map((r) => r.id);
  const picked = selectionState(selected, rowIds);
  const visibleSelected = picked === 'all' ? rows.length : picked === 'none' ? 0 : rowIds.filter((id) => selected.has(id)).length;
  const select = (next: Set<string>) => {
    setOwnSelected(next);
    onSelectionChange?.(next);
  };
  const toggleRow = (id: string) => select(selectionMode === 'single' ? (selected.has(id) ? new Set() : new Set([id])) : toggleSelection(selected, id));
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
    AccessibilityInfo.announceForAccessibility(
      active ? formatMessage(w.announceSorted, { column: name(active.id), direction: active.desc ? w.descending : w.ascending }) : w.announceUnsorted,
    );
  }, [sorting]);

  // A new sort or search starts from the first page.
  const order = `${JSON.stringify(view.sort)}\n${view.search}`;
  const lastOrder = useRef(order);
  const paging = useRef({ page, onPageChange });
  paging.current = { page, onPageChange };
  useEffect(() => {
    const target = lastOrder.current === order ? pageIndex : 0;
    lastOrder.current = order;
    if (requestedIndex !== target) paging.current.onPageChange?.(target);
  }, [order, pageIndex, requestedIndex]);

  // reveal: scroll the row with that id into view (for example the row of an error); a new seq asks again. A row on
  // another local page asks for that page first.
  const list = useRef<FlashListRef<Row<DataTableFeatures, T>>>(null);
  const revealIndex = rowIds.indexOf(reveal?.id ?? '');
  const pageOfRow = page && !remote ? Math.floor(matched.findIndex((r) => r.id === reveal?.id) / page.size) : -1;
  const revealAt = useRef({ index: revealIndex, pageOfRow });
  revealAt.current = { index: revealIndex, pageOfRow };
  const revealId = reveal?.id;
  // The row to keep above the Android soft keyboard once it opens; -1 when there is none.
  const keyboardReveal = useRef(-1);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new seq, id or page asks again; the index is read through a ref.
  useEffect(() => {
    if (revealId === undefined) return;
    const { index, pageOfRow: target } = revealAt.current;
    if (index < 0) {
      if (target >= 0 && target !== paging.current.page?.index) paging.current.onPageChange?.(target);
      return;
    }
    keyboardReveal.current = index;
    list.current?.scrollToIndex({ index, animated: false, viewPosition: 0.3 });
  }, [revealId, reveal?.seq, revealIndex >= 0]);

  // Android resizes the window for the soft keyboard, so the revealed row (an edited field in it) can end up under the
  // keyboard. The footer grows by the keyboard height and, once it is laid out, the row scrolls back into view. iOS keeps
  // the row in view through the scroll view's own keyboard insets.
  const [keyboardHeight, setKeyboardHeight] = useState(0);
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let pending: ReturnType<typeof setTimeout> | undefined;
    const shown = Keyboard.addListener('keyboardDidShow', (event) => {
      setKeyboardHeight(event.endCoordinates.height);
      const index = keyboardReveal.current;
      if (index < 0) return;
      clearTimeout(pending);
      pending = setTimeout(() => list.current?.scrollToIndex({ index, animated: false, viewPosition: 0 }), 120);
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      clearTimeout(pending);
      setKeyboardHeight(0);
      keyboardReveal.current = -1;
    });
    return () => {
      clearTimeout(pending);
      shown.remove();
      hidden.remove();
    };
  }, []);

  const emptyNode = searching && data.length > 0 ? words.filteredEmpty : empty === undefined || empty === null || empty === false ? words.empty : empty;
  const emptyContent =
    typeof emptyNode === 'string' || typeof emptyNode === 'number' || !isValidElement(emptyNode) ? (
      <Text style={{ color: t.fg3, padding: t.sp8, textAlign: 'center' }}>{emptyNode as string}</Text>
    ) : (
      emptyNode
    );

  const sortHeader = (header: (typeof headers)[number], column: number, asButton: boolean) => {
    const dir = header.column.getIsSorted();
    const label = String(header.column.columnDef.header ?? header.column.id);
    const sortable = header.column.getCanSort();
    return (
      <Pressable
        key={header.id}
        role={asButton ? 'button' : 'columnheader'}
        accessibilityRole={sortable || asButton ? 'button' : undefined}
        accessibilityLabel={label}
        accessibilityHint={sortable ? words.sortHint : undefined}
        accessibilityState={{ disabled: !sortable }}
        accessibilityValue={dir ? { text: dir === 'asc' ? words.ascending : words.descending } : undefined}
        aria-sort={asButton ? undefined : dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none'}
        disabled={!sortable}
        onPress={header.column.getToggleSortingHandler()}
        testID={asButton ? `sort-${header.column.id}` : undefined}
        style={
          asButton
            ? [styles.sortButton, { paddingHorizontal: t.sp4, minHeight: t.targetMin, borderColor: t.border, borderRadius: t.rAction }]
            : [styles.cell, { padding: t.sp4, minHeight: minRow, justifyContent: 'center' }]
        }
        // heading: TalkBack speaks "Heading" for a node whose collection item info says so (nothing else of it is spoken without a collection)
        {...(asButton ? {} : headingItem(column))}
      >
        <Text style={{ color: asButton ? t.fg2 : t.fg3, fontSize: t.fs1, fontWeight: '600', textTransform: 'uppercase' }}>
          {label}
          {dir ? (dir === 'asc' ? ' ▲' : ' ▼') : ''}
        </Text>
      </Pressable>
    );
  };

  const selectAllBox = (
    <Pressable
      role="checkbox"
      testID="select-all"
      accessibilityLabel={words.selectAll}
      accessibilityState={{ checked: picked === 'all' ? true : picked === 'some' ? 'mixed' : false }}
      onPress={() => select(toggleSelectAll(selected, rowIds))}
      style={[styles.check, { minHeight: t.targetMin, minWidth: t.targetMin }]}
    >
      <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ color: t.fg, fontSize: t.fs3 }}>
        {picked === 'all' ? '☑' : picked === 'some' ? '▣' : '☐'}
      </Text>
    </Pressable>
  );

  const rowBox = (row: (typeof rows)[number], height: number) => (
    <Pressable
      role="checkbox"
      testID={`select-${row.id}`}
      accessibilityLabel={formatMessage(words.selectRow, { label: getRowLabel ? getRowLabel(row.original) : row.id })}
      accessibilityState={{ checked: selected.has(row.id) }}
      onPress={() => toggleRow(row.id)}
      style={[styles.check, { minHeight: height, minWidth: t.targetMin }]}
    >
      <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ color: t.fg, fontSize: t.fs3 }}>
        {selected.has(row.id) ? '☑' : '☐'}
      </Text>
    </Pressable>
  );

  const cellText = (row: (typeof rows)[number], columnId: string) =>
    String(
      row
        .getAllCells()
        .find((c) => c.column.id === columnId)
        ?.getValue() ?? '',
    );

  // The first cell opens the row when there is a row action; otherwise it is plain text. On Android the button is the
  // focus stop of the first cell, so it carries the row and column position the cell label would.
  const titleText = (row: (typeof rows)[number], text: string, style: object, position?: number) =>
    onRowAction ? (
      <Pressable
        role="button"
        accessibilityLabel={position !== undefined && Platform.OS === 'android' ? cellLabel(text, position, 0, words) : text}
        testID={`open-${row.id}`}
        onPress={() => onRowAction(row.id)}
        style={{ minHeight: t.targetMin, justifyContent: 'center' }}
      >
        <Text style={[style, { color: t.accentText, textDecorationLine: 'underline' }]}>{text}</Text>
      </Pressable>
    ) : (
      <Text style={style}>{text}</Text>
    );

  const tableRow = (row: (typeof rows)[number], index: number) => {
    const hidden = range !== null && (index < range.first - 1 || index > range.last + 1);
    return (
      <View
        role="row"
        accessibilityElementsHidden={hidden}
        importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
        style={[styles.row, { borderBottomColor: t.border, borderBottomWidth: 1 }]}
      >
        {selecting ? rowBox(row, minRow) : null}
        {headers.map((header, column) => {
          const text = cellText(row, header.column.id);
          return (
            <View
              key={`${row.id}:${header.column.id}`}
              role="cell"
              style={[styles.cell, { padding: t.sp4, minHeight: minRow }]}
              {...(column === 0 && onRowAction ? {} : cellProps(text, index + 2, column, words))}
            >
              {column === 0 ? titleText(row, text, { color: t.fg, fontSize: t.fs2 }, index + 2) : <Text style={{ color: t.fg, fontSize: t.fs2 }}>{text}</Text>}
            </View>
          );
        })}
        {rowActions ? (
          <View role="cell" style={[styles.cell, { padding: t.sp4, minHeight: minRow }]}>
            {actionButtons(row, rowActions(row.original))}
          </View>
        ) : null}
      </View>
    );
  };

  // Row actions: one button each. A denied action stays visible and disabled, its reason is shown under it and spoken
  // as its hint, so a person learns why instead of meeting a missing button.
  const actionButtons = (row: (typeof rows)[number], actions: DataTableRowAction[]) => (
    <View style={[styles.row, styles.wrap, { gap: t.sp3 }]}>
      {actions.map((action) => (
        <View key={action.id} style={{ gap: t.sp1 }}>
          <Button testID={`action-${row.id}-${action.id}`} disabled={action.deniedReason !== undefined} accessibilityHint={action.deniedReason} onPress={action.onPress}>
            {action.label}
          </Button>
          {action.deniedReason ? (
            <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ color: t.fg3, fontSize: t.fs1 }}>
              {action.deniedReason}
            </Text>
          ) : null}
        </View>
      ))}
    </View>
  );

  const cardRow = (row: (typeof rows)[number], index: number) => {
    const hidden = range !== null && (index < range.first - 1 || index > range.last + 1);
    const [first, ...others] = headers;
    const title = first ? cellText(row, first.column.id) : row.id;
    return (
      <View
        testID={`card-${row.id}`}
        accessibilityElementsHidden={hidden}
        importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
        style={[styles.card, { gap: t.sp2, padding: t.sp4, marginBottom: t.sp4, borderColor: t.border, borderRadius: t.rMd, backgroundColor: t.surface }]}
      >
        <View style={[styles.row, { alignItems: 'center', gap: t.sp4 }]}>
          <View style={styles.cell}>{titleText(row, title, { color: t.fg, fontSize: t.fs3, fontWeight: '600' })}</View>
          {selecting ? rowBox(row, t.targetMin) : null}
        </View>
        {others.map((header) => {
          const name = headerLabel(header.column.id);
          const text = cellText(row, header.column.id);
          return (
            <View key={`${row.id}:${header.column.id}`} accessible accessibilityLabel={`${name}, ${text}`} style={[styles.row, { justifyContent: 'space-between', gap: t.sp4 }]}>
              <Text style={{ color: t.fg3, fontSize: t.fs1 }}>{name}</Text>
              <Text style={{ color: t.fg, fontSize: t.fs2, flexShrink: 1 }}>{text}</Text>
            </View>
          );
        })}
        {rowActions ? actionButtons(row, rowActions(row.original)) : null}
      </View>
    );
  };

  // The boxes that hide or show a column: every column but the first in the table's own order, unless it opts out.
  const toggles = columnToggles ? allHeaders.slice(1).filter((h) => (h.column.columnDef as { enableHiding?: boolean }).enableHiding !== false) : [];
  const toggleColumn = (id: string) => {
    const hidden = view.columns.hidden.includes(id);
    commit({ ...view, columns: { ...view.columns, hidden: hidden ? view.columns.hidden.filter((c) => c !== id) : [...view.columns.hidden, id] } });
  };
  const total = remote
    ? totalRows === undefined
      ? ({ state: 'unavailable' } as const)
      : ({ state: 'observed', value: totalRows } as const)
    : ({ state: 'observed', value: matched.length } as const);

  if (restricted)
    return (
      <View accessibilityLabel={rest['aria-label']} style={[styles.fill, { direction }]} testID={testID}>
        <Text role="status" accessibilityLiveRegion="polite" testID="data-table-restricted" style={{ color: t.fg3, padding: t.sp8, textAlign: 'center' }}>
          {typeof restricted === 'string' ? restricted : words.restricted}
        </Text>
      </View>
    );

  return (
    <View role="table" accessibilityLabel={rest['aria-label']} style={[styles.fill, { direction }]} testID={testID}>
      {freshness ? (
        <View style={{ paddingHorizontal: t.sp4, paddingTop: t.sp2 }}>
          <FreshnessBadge {...freshness} />
        </View>
      ) : null}
      {coverage ? <PartialBanner coverage={coverage} /> : null}
      {toggles.length ? (
        <View accessibilityLabel={words.columns} testID="data-table-columns" style={[styles.row, styles.wrap, { gap: t.sp3, paddingHorizontal: t.sp4 }]}>
          {toggles.map((h) => {
            const shown = !view.columns.hidden.includes(h.column.id);
            const name = String(h.column.columnDef.header ?? h.column.id);
            return (
              <Pressable
                key={h.column.id}
                role="checkbox"
                testID={`toggle-${h.column.id}`}
                accessibilityLabel={name}
                accessibilityState={{ checked: shown }}
                onPress={() => toggleColumn(h.column.id)}
                style={[styles.row, { alignItems: 'center', gap: t.sp2, minHeight: t.targetMin }]}
              >
                <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ color: t.fg, fontSize: t.fs3 }}>
                  {shown ? '☑' : '☐'}
                </Text>
                <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{name}</Text>
              </Pressable>
            );
          })}
        </View>
      ) : null}
      {selecting ? (
        <Text role="status" accessibilityLiveRegion="polite" testID="selection-summary" style={{ color: t.fg2, fontSize: t.fs1, padding: t.sp4 }}>
          {visibleSelected === selected.size
            ? describeSelection(visibleSelected, rows.length, hasMore, summaryWords)
            : `${summaryWords.some(selected.size)} (${formatMessage(words.matching, { matching: visibleSelected, total: selected.size })})`}
        </Text>
      ) : null}
      {searching ? (
        <Text role="status" accessibilityLiveRegion="polite" testID="data-table-matching" style={{ color: t.fg3, fontSize: t.fs1, paddingHorizontal: t.sp4 }}>
          {formatMessage(words.matching, { matching: matched.length, total: data.length })}
        </Text>
      ) : null}
      {cards ? (
        <View style={[styles.row, styles.wrap, { gap: t.sp3, padding: t.sp4 }]}>
          {selectionMode === 'multiple' ? selectAllBox : null}
          {headers.filter((h) => h.column.getCanSort()).map((header, column) => sortHeader(header, column, true))}
        </View>
      ) : (
        <View role="row" style={[styles.row, { borderBottomColor: t.borderStrong, borderBottomWidth: 1 }]}>
          {selectionMode === 'multiple' ? selectAllBox : selecting ? <View style={[styles.check, { minWidth: t.targetMin }]} /> : null}
          {headers.map((header, column) => sortHeader(header, column, false))}
          {rowActions ? (
            <View role="columnheader" style={[styles.cell, { padding: t.sp4, minHeight: minRow, justifyContent: 'center' }]}>
              <Text style={{ color: t.fg3, fontSize: t.fs1, fontWeight: '600', textTransform: 'uppercase' }}>{words.actions}</Text>
            </View>
          ) : null}
        </View>
      )}
      <FlashList
        ref={list}
        testID="data-list-scroll"
        data={rows}
        keyExtractor={(row) => row.id}
        extraData={{ sorting, range, selected, selecting, cards, headers: headers.map((h) => h.column.id).join(), minRow, words, rowActions }}
        refreshing={onRefresh ? !!isRefreshing : undefined}
        onRefresh={onRefresh}
        onEndReached={() => {
          if (autoLoadMore && onLoadMore && hasMore && !isLoadingMore && !loadMoreError) onLoadMore();
        }}
        onEndReachedThreshold={0.5}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewability}
        contentContainerStyle={cards ? { paddingHorizontal: t.sp4 } : undefined}
        renderItem={({ item: row, index }) => (cards ? cardRow(row, index) : tableRow(row, index))}
        ListEmptyComponent={isLoading ? <Skeleton label={words.loading} /> : error ? <ErrorState error={error} onRetry={onRetry} /> : emptyContent}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        ListFooterComponent={
          <>
            {onLoadMore && (rows.length > 0 || loadMoreError || (hasMore && (data.length > 0 || !autoLoadMore))) ? (
              <LoadMore hasMore={hasMore} isLoading={isLoadingMore} onLoadMore={onLoadMore} error={loadMoreError} labels={loadMoreLabels} />
            ) : null}
            {keyboardHeight ? <View testID="keyboard-space" style={{ height: keyboardHeight }} /> : null}
          </>
        }
      />
      {page && onPageChange ? (
        <Pagination
          window={pageWindow({ page: pageIndex + 1, pageSize: page.size, total, loaded: rows.length })}
          onPrevious={() => onPageChange(Math.max(0, pageIndex - 1))}
          onNext={() => onPageChange(pageIndex + 1)}
          isLoading={isLoading}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row' },
  wrap: { flexWrap: 'wrap' },
  cell: { flex: 1 },
  check: { alignItems: 'center', justifyContent: 'center' },
  card: { borderWidth: 1 },
  sortButton: { borderWidth: 1, justifyContent: 'center' },
});
