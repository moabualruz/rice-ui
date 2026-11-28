import { type DataTableFeatures, type DataTableProps, defaultDataTableLabels } from '@moabualruz/rice-ui-core/contracts';
import { emptyView, type ViewState } from '@moabualruz/rice-ui-core/data';
import { formatMessage, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import {
  columnFilteringFeature,
  createColumnHelper,
  createFilteredRowModel,
  createSortedRowModel,
  filterFn_includesString,
  flexRender,
  globalFilteringFeature,
  type RowData,
  rowSortingFeature,
  type SortingState,
  sortFn_alphanumeric,
  sortFn_text,
  tableFeatures,
  useTable,
} from '@tanstack/react-table';
import { type ReactNode, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import {
  Cell,
  Checkbox,
  Collection,
  Column,
  ColumnResizer,
  ResizableTableContainer,
  Row,
  type Selection,
  type SortDescriptor,
  Table,
  TableBody,
  TableHeader,
  TableLayout,
  TableLoadMoreItem,
  useTableOptions,
  Virtualizer,
} from 'react-aria-components';

import { ErrorState } from '../data/states';
import { Skeleton } from '../ui/kit';

// DataTable pairs TanStack Table (the headless model: columns, sorted and searched rows) with React Aria Components' Table
// (the accessible grid: role="grid", row and column headers, aria-sort, arrow-key navigation, sortable header activation by
// mouse, touch and keyboard, single or multiple row selection with a select-all box, row actions, column resizing, and,
// with `virtualized`, a windowed body that keeps aria-rowcount and aria-rowindex true for rows that are not in the DOM).
//
// The state a person sets (sort, search, which columns show and in what order, column widths, density) is one ViewState
// from @moabualruz/rice-ui-core/data: controlled with `view` and `onViewChange`, or kept inside the table. It serializes to
// JSON and to route parameters (viewRouteParams), so FilterBar, SavedViewMenu and a router can store and restore it.
//
// The props are the shared contract (DataTableProps in @moabualruz/rice-ui-core/contracts); the native DataTable takes the
// same type. Web ignores the native-only props (selectionLabels, getRowLabel, onRefresh, autoLoadMore, loadMoreError,
// loadMoreLabels, testID), as the contract documents. Words come from useLabels('dataTable', labels).

export const dataTableFeatures: DataTableFeatures = tableFeatures({
  rowSortingFeature,
  columnFilteringFeature,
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

const HEADING_HEIGHT = 34;
const ROW_HEIGHT = { comfortable: 40, compact: 30 } as const;
const PHONE_QUERY = '(max-width: 599.98px)';

const s = stylex.create({
  scroller: { overflow: 'auto', maxWidth: '100%', outlineStyle: 'none' },
  table: { width: '100%', borderCollapse: 'collapse', color: t.fg, fontVariantNumeric: 'tabular-nums', outlineStyle: 'none' },
  th: {
    position: 'sticky',
    top: 0,
    zIndex: 1,
    backgroundColor: t.bg,
    textAlign: 'start',
    height: `${HEADING_HEIGHT}px`,
    paddingBlock: 0,
    paddingInline: t.sp4,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: t.borderStrong,
    fontSize: t.fs1,
    letterSpacing: t.trackCaps,
    textTransform: 'uppercase',
    fontWeight: t.fwEmph,
    color: t.fg3,
    whiteSpace: 'nowrap',
    outlineStyle: 'none',
    boxSizing: 'border-box',
  },
  thFocus: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '-2px', outlineColor: t.focus },
  td: {
    padding: t.sp4,
    borderBottomWidth: '1px',
    borderBottomStyle: 'solid',
    borderBottomColor: t.border,
    outlineStyle: 'none',
    boxSizing: 'border-box',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  tdCompact: { paddingBlock: t.sp2 },
  tdFocus: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '-2px', outlineColor: t.focus },
  select: { width: '44px', textAlign: 'center' },
  selectControl: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: '24px', minHeight: '24px' },
  row: { outlineStyle: 'none', backgroundColor: 'transparent' },
  rowAction: { cursor: 'pointer' },
  rowHovered: { backgroundColor: t.surface },
  rowSelected: { backgroundColor: t.accentSoft },
  rowFocus: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '-2px', outlineColor: t.focus },
  refreshing: { display: 'block', paddingBlock: t.sp2, color: t.fg3, fontSize: t.fs1 },
  empty: { padding: t.sp8, color: t.fg3, textAlign: 'center' },
  arrow: { marginInlineStart: t.sp3 },
  headInner: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: t.sp3, minWidth: 0 },
  headText: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' },
  resizer: {
    position: 'absolute',
    insetBlock: 0,
    insetInlineEnd: 0,
    width: '8px',
    cursor: 'col-resize',
    backgroundColor: 'transparent',
    boxSizing: 'border-box',
    borderInlineEndWidth: '2px',
    borderInlineEndStyle: 'solid',
    borderInlineEndColor: t.border,
    outlineStyle: 'none',
  },
  resizerActive: { borderInlineEndColor: t.focus },
  box: {
    display: 'inline-grid',
    placeItems: 'center',
    width: '20px',
    height: '20px',
    boxSizing: 'border-box',
    borderWidth: '2px',
    borderStyle: 'solid',
    borderColor: t.borderStrong,
    borderRadius: t.rSm,
    backgroundColor: t.surfaceSunk,
    color: t.accentFg,
  },
  boxOn: { backgroundColor: t.accent, borderColor: t.accent },
  boxFocus: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '2px', outlineColor: t.focus },
  // Cards: the same grid, restyled. Every row is a card, every cell a line with its column name. The header row stays: its
  // sortable headers and the select-all box become a wrapping row of controls above the cards (an inline header cell
  // flows in one anonymous table cell), and the other headers leave the screen but still name the cells.
  cardTable: { display: 'block' },
  cardHeader: { display: 'block', marginBlockEnd: t.sp3 },
  cardTh: {
    display: 'inline-flex',
    alignItems: 'center',
    position: 'static',
    width: 'auto',
    height: 'auto',
    minHeight: '44px',
    marginInlineEnd: t.sp3,
    marginBlockEnd: t.sp3,
    whiteSpace: 'normal',
    borderTopWidth: '1px',
    borderBottomWidth: '1px',
    borderInlineStartWidth: '1px',
    borderInlineEndWidth: '1px',
    borderTopStyle: 'solid',
    borderBottomStyle: 'solid',
    borderInlineStartStyle: 'solid',
    borderInlineEndStyle: 'solid',
    borderTopColor: t.border,
    borderBottomColor: t.border,
    borderInlineStartColor: t.border,
    borderInlineEndColor: t.border,
    borderRadius: t.rMd,
    cursor: 'pointer',
  },
  visuallyHidden: {
    position: 'absolute',
    width: '1px',
    height: '1px',
    overflow: 'hidden',
    clipPath: 'inset(50%)',
    whiteSpace: 'nowrap',
  },
  cardBody: { display: 'grid', gap: t.sp4 },
  cardRow: {
    display: 'grid',
    gap: t.sp2,
    padding: t.sp4,
    borderWidth: '1px',
    borderStyle: 'solid',
    borderColor: t.border,
    borderRadius: t.rMd,
  },
  cardCell: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: t.sp4,
    padding: 0,
    borderBottomWidth: 0,
    overflow: 'visible',
    overflowWrap: 'anywhere',
  },
  cardTitle: { fontWeight: t.fwEmph, fontSize: t.fs3 },
  cardLabel: { color: t.fg3, fontSize: t.fs1, flexShrink: 0 },
  cardSelect: { width: 'auto', justifyContent: 'flex-start' },
});

function SelectBox() {
  return (
    <Checkbox slot="selection" className={stylex.props(s.selectControl).className ?? ''}>
      {({ isSelected, isIndeterminate, isFocusVisible }) => (
        <span {...stylex.props(s.box, (isSelected || isIndeterminate) && s.boxOn, isFocusVisible && s.boxFocus)}>
          <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            {isIndeterminate ? <path d="M2.5 6h7" /> : isSelected ? <path d="M2.5 6.5l2.5 2.5 4.5-5.5" /> : null}
          </svg>
        </span>
      )}
    </Checkbox>
  );
}

function HeaderWithSelection({ cards, selectionName, children }: { cards: boolean; selectionName: string; children: ReactNode }) {
  const { selectionBehavior, selectionMode } = useTableOptions();
  return (
    <TableHeader className={stylex.props(cards && s.cardHeader).className ?? ''}>
      {selectionBehavior === 'toggle' && (
        <Column
          width={44}
          minWidth={44}
          maxWidth={44}
          className={stylex.props(s.th, s.select, cards && s.cardTh, cards && selectionMode !== 'multiple' && s.visuallyHidden).className ?? ''}
        >
          {selectionMode === 'multiple' ? <SelectBox /> : <span {...stylex.props(s.visuallyHidden)}>{selectionName}</span>}
        </Column>
      )}
      {children}
    </TableHeader>
  );
}

type RowShape = { id: string; compact: boolean; cards: boolean; action: boolean; height?: number; children: ReactNode };

function RowWithSelection({ id, compact, cards, action, height, children }: RowShape) {
  const { selectionBehavior } = useTableOptions();
  return (
    <Row
      id={id}
      data-row-id={id}
      // The cells of a windowed row are positioned by the layout, so the row itself has no height; giving it one makes the focus ring a box.
      style={height === undefined ? undefined : { height }}
      className={({ isHovered, isSelected, isFocusVisible }) =>
        stylex.props(s.row, cards && s.cardRow, action && s.rowAction, isHovered && s.rowHovered, isSelected && s.rowSelected, isFocusVisible && s.rowFocus).className ?? ''
      }
    >
      {selectionBehavior === 'toggle' && (
        <Cell className={stylex.props(s.td, compact && s.tdCompact, s.select, cards && s.cardCell, cards && s.cardSelect).className ?? ''}>
          <SelectBox />
        </Cell>
      )}
      {children}
    </Row>
  );
}

// usePhone follows the phone width media query; false where matchMedia does not exist (tests, server rendering).
function usePhone(enabled: boolean): boolean {
  return useSyncExternalStore(
    (notify) => {
      if (!enabled || typeof window === 'undefined' || !window.matchMedia) return () => {};
      const query = window.matchMedia(PHONE_QUERY);
      query.addEventListener('change', notify);
      return () => query.removeEventListener('change', notify);
    },
    () => enabled && typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(PHONE_QUERY).matches,
    () => false,
  );
}

const noSorting: NonNullable<DataTableProps<RowData>['initialSorting']> = [];
const noop = () => {};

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
  onRowAction,
  reveal,
  layout = 'table',
  isResizable,
  height,
  virtualized,
  isLoading,
  isRefreshing,
  error,
  onRetry,
  onLoadMore,
  hasMore,
  isLoadingMore,
  labels,
  ...rest
}: DataTableProps<T>) {
  const l = useLabels('dataTable', labels);
  const [own, setOwn] = useState<ViewState>(() => defaultView ?? { ...emptyView(), sort: initialSorting.map(({ id, desc }) => ({ id, desc })) });
  const view = controlled ?? own;
  const commit = (next: ViewState) => {
    setOwn(next);
    onViewChange?.(next);
  };
  const [ownSelected, setOwnSelected] = useState<ReadonlySet<string>>(new Set());
  const selected = selectedIds ?? ownSelected;
  const phone = usePhone(layout === 'auto');
  const cards = !virtualized && (layout === 'cards' || (layout === 'auto' && phone));

  const remote = processing === 'remote';
  const sorting: SortingState = view.sort.map(({ id, desc }) => ({ id, desc }));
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
  const rows = table.getRowModel().rows;
  const compact = view.density === 'compact';
  const searching = !remote && view.search.trim() !== '' && allHeaders.some((h) => h.column.getCanGlobalFilter());

  const sort = view.sort[0];
  const descriptor: SortDescriptor | undefined = sort ? { column: sort.id, direction: sort.desc ? 'descending' : 'ascending' } : undefined;
  const firstId = headers[0]?.column.id;

  const selection: Selection | undefined = selectionMode !== 'none' ? new Set<string>(selected) : undefined;
  const onSelection = (next: Selection) => {
    // Rows the search hides keep their selection, as on native: select all and clear all act on the shown rows only.
    const shown = new Set(rows.map((r) => r.id));
    const picked = next === 'all' ? [...shown] : [...next].map(String);
    const kept = selectionMode === 'multiple' ? [...selected].filter((id) => !shown.has(id)) : [];
    const ids = new Set([...kept, ...picked]);
    setOwnSelected(ids);
    onSelectionChange?.(ids);
  };

  // reveal: scroll the row into view. A windowed row may not be in the DOM, so the scroller moves to its offset first.
  const tableRef = useRef<HTMLTableElement>(null);
  const rowIndex = rows.findIndex((r) => r.id === reveal?.id);
  const reveals = useRef({ rowIndex, density: view.density });
  reveals.current = { rowIndex, density: view.density };
  const revealId = reveal?.id;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new seq or id asks again; the rest is read through a ref.
  useEffect(() => {
    if (revealId === undefined) return;
    const node = tableRef.current;
    if (!node) return;
    const find = () => [...node.querySelectorAll<HTMLElement>('[data-row-id]')].find((el) => el.dataset.rowId === revealId);
    const found = find();
    if (found) {
      found.scrollIntoView?.({ block: 'nearest' });
      return;
    }
    // Not in the DOM yet: React Aria renders the collection after this effect, and a windowed body renders only the rows
    // in view. Move a windowed scroller to the row offset, then look again on the next frame.
    const { rowIndex: index, density } = reveals.current;
    if (index < 0) return;
    if (virtualized) node.scrollTop = Math.max(0, index * ROW_HEIGHT[density] - ROW_HEIGHT[density]);
    const frame = requestAnimationFrame(() => find()?.scrollIntoView?.({ block: 'nearest' }));
    return () => cancelAnimationFrame(frame);
  }, [revealId, reveal?.seq, virtualized]);

  const emptyState = () => (
    <div {...stylex.props(s.empty)}>
      {isLoading ? (
        <Skeleton rows={5} label={l.loading} />
      ) : error ? (
        <ErrorState error={error} onRetry={onRetry} />
      ) : searching && data.length > 0 ? (
        l.filteredEmpty
      ) : (
        (empty ?? l.empty)
      )}
    </div>
  );

  const widthOf = (id: string) => view.columns.widths[id];
  const onResizeEnd = (widths: Map<unknown, unknown>) => {
    const next: Record<string, number> = { ...view.columns.widths };
    for (const [id, w] of widths) if (typeof w === 'number') next[String(id)] = Math.round(w);
    commit({ ...view, columns: { ...view.columns, widths: next } });
  };
  const headerOf = (columnId: string) => {
    const header = headers.find((h) => h.column.id === columnId);
    return header ? flexRender(header.column.columnDef.header, header.getContext()) : null;
  };

  const body = (
    <Table
      ref={tableRef}
      aria-label={rest['aria-label']}
      sortDescriptor={descriptor}
      onSortChange={(d) => commit({ ...view, sort: [{ id: String(d.column), desc: d.direction === 'descending' }] })}
      selectionMode={selectionMode}
      selectionBehavior="toggle"
      selectedKeys={selection}
      onSelectionChange={onSelection}
      {...(onRowAction ? { onRowAction: (key: string | number) => onRowAction(String(key)) } : {})}
      className={stylex.props(s.table, cards && s.cardTable, height !== undefined && !isResizable && s.scroller).className ?? ''}
      style={height !== undefined && !isResizable ? { height } : undefined}
    >
      <HeaderWithSelection cards={cards} selectionName={l.selection}>
        <Collection items={headers.map((h) => ({ id: h.column.id, header: h }))}>
          {({ header }) => (
            <Column
              id={header.column.id}
              isRowHeader={header.column.id === firstId}
              allowsSorting={header.column.getCanSort()}
              {...(widthOf(header.column.id) !== undefined ? { width: widthOf(header.column.id) } : {})}
              className={({ isFocusVisible }) =>
                stylex.props(s.th, cards && s.cardTh, cards && !header.column.getCanSort() && s.visuallyHidden, isFocusVisible && s.thFocus).className ?? ''
              }
            >
              {({ sortDirection }) => (
                <div {...stylex.props(s.headInner)}>
                  <span {...stylex.props(s.headText)}>
                    {flexRender(header.column.columnDef.header, header.getContext())}
                    {sortDirection ? (
                      <span aria-hidden="true" {...stylex.props(s.arrow)}>
                        {sortDirection === 'ascending' ? '▲' : '▼'}
                      </span>
                    ) : null}
                  </span>
                  {isResizable && !cards ? <ColumnResizer className={({ isResizing }) => stylex.props(s.resizer, isResizing && s.resizerActive).className ?? ''} /> : null}
                </div>
              )}
            </Column>
          )}
        </Collection>
      </HeaderWithSelection>
      <TableBody renderEmptyState={emptyState} className={stylex.props(cards && s.cardBody).className ?? ''}>
        {/* The rows are cached by item; a change of layout, density, columns or row action renders them again. */}
        <Collection items={rows} dependencies={[cards, compact, headers.map((h) => h.column.id).join(), onRowAction, virtualized]}>
          {(row) => (
            <RowWithSelection id={row.id} compact={compact} cards={cards} action={!!onRowAction} height={virtualized ? ROW_HEIGHT[view.density] : undefined}>
              <Collection items={headers.map((h) => ({ id: `${row.id}:${h.column.id}`, columnId: h.column.id }))}>
                {({ columnId }) => {
                  const cell = row.getAllCells().find((c) => c.column.id === columnId);
                  const title = columnId === firstId;
                  return (
                    <Cell
                      id={`${row.id}:${columnId}`}
                      className={({ isFocusVisible }) =>
                        stylex.props(s.td, compact && s.tdCompact, cards && s.cardCell, cards && title && s.cardTitle, isFocusVisible && s.tdFocus).className ?? ''
                      }
                    >
                      {cards && !title ? (
                        <span aria-hidden="true" {...stylex.props(s.cardLabel)}>
                          {headerOf(columnId)}
                        </span>
                      ) : null}
                      {cell ? flexRender(cell.column.columnDef.cell, cell.getContext()) : null}
                    </Cell>
                  );
                }}
              </Collection>
            </RowWithSelection>
          )}
        </Collection>
        {onLoadMore && hasMore ? <TableLoadMoreItem onLoadMore={onLoadMore} isLoading={isLoadingMore} /> : null}
      </TableBody>
    </Table>
  );

  const status = isRefreshing ? (
    <span role="status" {...stylex.props(s.refreshing)}>
      {l.refreshing}
    </span>
  ) : null;
  // While a search narrows the rows, a polite status says how many match.
  const matching = searching ? (
    <span role="status" data-testid="data-table-matching" {...stylex.props(s.refreshing)}>
      {formatMessage(l.matching, { matching: rows.length, total: data.length })}
    </span>
  ) : null;
  // aria-busy sits on a wrapper: the React Aria table does not pass the attribute through to its grid.
  const withStatus = (node: ReactNode) => (
    <div aria-busy={isRefreshing || undefined}>
      {status}
      {matching}
      {node}
    </div>
  );
  if (!isResizable && !virtualized) return withStatus(body);
  const scroll = { height, overflow: 'auto', maxWidth: '100%' } as const;
  const resizable =
    isResizable && !cards ? (
      <ResizableTableContainer onResizeEnd={onResizeEnd} style={height !== undefined ? scroll : { maxWidth: '100%', overflow: 'auto' }}>
        {body}
      </ResizableTableContainer>
    ) : (
      body
    );
  return withStatus(
    virtualized ? (
      <Virtualizer layout={TableLayout} layoutOptions={{ rowHeight: ROW_HEIGHT[view.density], headingHeight: HEADING_HEIGHT }}>
        {resizable}
      </Virtualizer>
    ) : (
      resizable
    ),
  );
}
