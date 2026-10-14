import { type ApiError, emptyView, type ViewState } from '@moabualruz/rice-ui-core/data';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import {
  type ColumnDef,
  createColumnHelper,
  createSortedRowModel,
  flexRender,
  type RowData,
  rowSortingFeature,
  type SortingState,
  sortFn_alphanumeric,
  sortFn_text,
  tableFeatures,
  useTable,
} from '@tanstack/react-table';
import { type ReactNode, useMemo, useState } from 'react';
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

// DataTable pairs TanStack Table (the headless model: columns, sorted rows) with React Aria Components' Table (the
// accessible grid: role="grid", row and column headers, aria-sort, arrow-key navigation, sortable header activation by
// mouse, touch and keyboard, row selection with a select-all box, column resizing, and, with `virtualized`, a windowed
// body that keeps aria-rowcount and aria-rowindex true for rows that are not in the DOM).
//
// The state a person sets (sort, which columns show and in what order, column widths, density) is one ViewState from
// @moabualruz/rice-ui-core/data: controlled with `view` and `onViewChange`, or kept inside the table. It serializes to
// JSON, so FilterBar and SavedViewMenu can store and restore it.

export const dataTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text },
});

export const columnHelper = <T extends RowData>() => createColumnHelper<typeof dataTableFeatures, T>();
export type DataTableColumns<T extends RowData> = ColumnDef<typeof dataTableFeatures, T>[];

const HEADING_HEIGHT = 34;
const ROW_HEIGHT = { comfortable: 40, compact: 30 } as const;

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

function HeaderWithSelection({ children }: { children: ReactNode }) {
  const { selectionBehavior, selectionMode } = useTableOptions();
  return (
    <TableHeader>
      {selectionBehavior === 'toggle' && (
        <Column width={44} minWidth={44} maxWidth={44} className={stylex.props(s.th, s.select).className ?? ''}>
          {selectionMode === 'multiple' ? <SelectBox /> : null}
        </Column>
      )}
      {children}
    </TableHeader>
  );
}

function RowWithSelection({ id, compact, height, children }: { id: string; compact: boolean; height?: number; children: ReactNode }) {
  const { selectionBehavior } = useTableOptions();
  return (
    <Row
      id={id}
      // The cells of a windowed row are positioned by the layout, so the row itself has no height; giving it one makes the focus ring a box.
      style={height === undefined ? undefined : { height }}
      className={({ isHovered, isSelected, isFocusVisible }) =>
        stylex.props(s.row, isHovered && s.rowHovered, isSelected && s.rowSelected, isFocusVisible && s.rowFocus).className ?? ''
      }
    >
      {selectionBehavior === 'toggle' && (
        <Cell className={stylex.props(s.td, compact && s.tdCompact, s.select).className ?? ''}>
          <SelectBox />
        </Cell>
      )}
      {children}
    </Row>
  );
}

export type DataTableLabels = { loading: string; refreshing: string };
export const defaultDataTableLabels: DataTableLabels = { loading: 'Loading rows', refreshing: 'Refreshing' };

export type DataTableProps<T extends RowData> = {
  /** Names the table for assistive technology; required. */
  'aria-label': string;
  data: T[];
  columns: DataTableColumns<T>;
  getRowId: (row: T) => string;
  /** The sort the table starts with; ignored when `view` or `defaultView` is given. */
  initialSorting?: SortingState;
  empty?: ReactNode;
  /** The state a person set, controlled. */
  view?: ViewState;
  /** The state to start from when the table keeps its own. */
  defaultView?: ViewState;
  onViewChange?: (view: ViewState) => void;
  /** multiple adds a checkbox column with a select-all box in the header. */
  selectionMode?: 'none' | 'multiple';
  selectedIds?: ReadonlySet<string>;
  onSelectionChange?: (ids: Set<string>) => void;
  /** Each column gets a resize handle (mouse, touch and keyboard); the widths go into the view. */
  isResizable?: boolean;
  /** A fixed height in pixels: the rows scroll inside the table and the header stays in view. Required for `virtualized`. */
  height?: number;
  /** Renders only the rows in view (React Aria Virtualizer); aria-rowcount and aria-rowindex stay true. Needs `height`. */
  virtualized?: boolean;
  isLoading?: boolean;
  /** True while the rows are being fetched again: the rows stay, the grid is marked busy and a polite status says Refreshing. */
  isRefreshing?: boolean;
  error?: ApiError;
  onRetry?: () => void;
  /** Asked for when the person scrolls near the end of the loaded rows; pair it with hasMore. */
  onLoadMore?: () => void;
  hasMore?: boolean;
  isLoadingMore?: boolean;
  labels?: Partial<DataTableLabels>;
};

const noSorting: SortingState = [];

export function DataTable<T extends RowData>({
  data,
  columns,
  getRowId,
  initialSorting = noSorting,
  empty = 'No rows',
  view: controlled,
  defaultView,
  onViewChange,
  selectionMode = 'none',
  selectedIds,
  onSelectionChange,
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
  const l = { ...defaultDataTableLabels, ...labels };
  const [own, setOwn] = useState<ViewState>(() => defaultView ?? { ...emptyView(), sort: initialSorting.map(({ id, desc }) => ({ id, desc })) });
  const view = controlled ?? own;
  const commit = (next: ViewState) => {
    setOwn(next);
    onViewChange?.(next);
  };
  const [ownSelected, setOwnSelected] = useState<ReadonlySet<string>>(new Set());
  const selected = selectedIds ?? ownSelected;

  const sorting: SortingState = view.sort.map(({ id, desc }) => ({ id, desc }));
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
  const compact = view.density === 'compact';

  const sort = view.sort[0];
  const descriptor: SortDescriptor | undefined = sort ? { column: sort.id, direction: sort.desc ? 'descending' : 'ascending' } : undefined;
  const firstId = headers[0]?.column.id;

  const selection: Selection | undefined = selectionMode === 'multiple' ? new Set<string>(selected) : undefined;
  const onSelection = (next: Selection) => {
    const ids = next === 'all' ? new Set(rows.map((r) => r.id)) : new Set([...next].map(String));
    setOwnSelected(ids);
    onSelectionChange?.(ids);
  };

  const emptyState = () => (
    <div {...stylex.props(s.empty)}>{isLoading ? <Skeleton rows={5} label={l.loading} /> : error ? <ErrorState error={error} onRetry={onRetry} /> : empty}</div>
  );

  const widthOf = (id: string) => view.columns.widths[id];
  const onResizeEnd = (widths: Map<unknown, unknown>) => {
    const next: Record<string, number> = { ...view.columns.widths };
    for (const [id, w] of widths) if (typeof w === 'number') next[String(id)] = Math.round(w);
    commit({ ...view, columns: { ...view.columns, widths: next } });
  };

  const body = (
    <Table
      aria-label={rest['aria-label']}
      sortDescriptor={descriptor}
      onSortChange={(d) => commit({ ...view, sort: [{ id: String(d.column), desc: d.direction === 'descending' }] })}
      selectionMode={selectionMode}
      selectionBehavior="toggle"
      selectedKeys={selection}
      onSelectionChange={onSelection}
      className={stylex.props(s.table, height !== undefined && !isResizable && s.scroller).className ?? ''}
      style={height !== undefined && !isResizable ? { height } : undefined}
    >
      <HeaderWithSelection>
        <Collection items={headers.map((h) => ({ id: h.column.id, header: h }))}>
          {({ header }) => (
            <Column
              id={header.column.id}
              isRowHeader={header.column.id === firstId}
              allowsSorting={header.column.getCanSort()}
              {...(widthOf(header.column.id) !== undefined ? { width: widthOf(header.column.id) } : {})}
              className={({ isFocusVisible }) => stylex.props(s.th, isFocusVisible && s.thFocus).className ?? ''}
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
                  {isResizable ? <ColumnResizer className={({ isResizing }) => stylex.props(s.resizer, isResizing && s.resizerActive).className ?? ''} /> : null}
                </div>
              )}
            </Column>
          )}
        </Collection>
      </HeaderWithSelection>
      <TableBody renderEmptyState={emptyState}>
        <Collection items={rows}>
          {(row) => (
            <RowWithSelection id={row.id} compact={compact} height={virtualized ? ROW_HEIGHT[view.density] : undefined}>
              <Collection items={headers.map((h) => ({ id: `${row.id}:${h.column.id}`, columnId: h.column.id }))}>
                {({ columnId }) => {
                  const cell = row.getAllCells().find((c) => c.column.id === columnId);
                  return (
                    <Cell id={`${row.id}:${columnId}`} className={({ isFocusVisible }) => stylex.props(s.td, compact && s.tdCompact, isFocusVisible && s.tdFocus).className ?? ''}>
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
  // aria-busy sits on a wrapper: the React Aria table does not pass the attribute through to its grid.
  const withStatus = (node: ReactNode) => (
    <div aria-busy={isRefreshing || undefined}>
      {status}
      {node}
    </div>
  );
  if (!isResizable && !virtualized) return withStatus(body);
  const scroll = { height, overflow: 'auto', maxWidth: '100%' } as const;
  const resizable = isResizable ? (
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
