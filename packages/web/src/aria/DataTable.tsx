import { type DataTableFeatures, type DataTableProps, type DataTableRowAction, defaultDataTableLabels } from '@moabualruz/rice-ui-core/contracts';
import { emptyView, localPageIndex, pageWindow, type ViewState } from '@moabualruz/rice-ui-core/data';
import { formatMessage, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import {
  columnFilteringFeature,
  columnVisibilityFeature,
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
import { type ReactNode, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from 'react';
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

import { LoadMoreFooter, Pagination } from '../data/Pagination';
import { ErrorState, PartialBanner } from '../data/states';
import { Checkbox as Box } from '../forms/Checkbox';
import { useScrollFocus } from '../overlays/useScrollFocus';
import { FreshnessBadge } from '../status/FreshnessBadge';
import { IconGlyph } from '../ui/Icon';
import { Skeleton } from '../ui/kit';
import { bp } from '../ui/media.stylex';
import { ActionButton } from './ActionButton';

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
// same type. Web ignores the native-only props (selectionLabels, getRowLabel, onRefresh, testID), as the contract
// documents. Words come from useLabels('dataTable', labels).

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
export type { DataTableColumns, DataTableFreshness, DataTableLabels, DataTableLayout, DataTablePage, DataTableProps, DataTableRowAction } from '@moabualruz/rice-ui-core/contracts';
export { defaultDataTableLabels };

const HEADING_HEIGHT = 34;
const ROW_HEIGHT = { comfortable: 40, compact: 30 } as const;
const PHONE_QUERY = '(max-width: 599.98px)';

// Only the action cell can add lines. Keep every other cell at the density height
// and let the layout take the maximum across the row.
class ActionLayout extends TableLayout<unknown> {
  protected buildCell(...args: Parameters<TableLayout<unknown>['buildCell']>) {
    const cell = super.buildCell(...args);
    if (!args[0].props['data-multiline']) {
      cell.layoutInfo.estimatedSize = false;
      cell.layoutInfo.rect.height = this.getEstimatedRowHeight();
    }
    return cell;
  }
}

function findRow(node: HTMLElement, id: string) {
  return [...node.querySelectorAll<HTMLElement>('[data-row-id]')].find((el) => el.dataset.rowId === id);
}

const s = stylex.create({
  scroller: {
    overflow: 'auto',
    maxWidth: '100%',
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '2px',
    outlineColor: t.focus,
  },
  table: { width: '100%', borderCollapse: 'collapse', color: t.fg, fontVariantNumeric: 'tabular-nums', outlineStyle: 'none' },
  th: {
    position: 'sticky',
    insetBlockStart: 0,
    zIndex: 1,
    backgroundColor: t.surfaceSunk,
    textAlign: 'start',
    height: `${HEADING_HEIGHT}px`,
    paddingBlock: 0,
    paddingInline: t.sp4,
    borderBlockEndWidth: '1px',
    borderBlockEndStyle: 'solid',
    borderBlockEndColor: t.borderStrong,
    fontSize: t.fs1,
    letterSpacing: t.trackCaps,
    textTransform: 'uppercase',
    fontWeight: t.fwEmph,
    color: t.fg3,
    whiteSpace: 'nowrap',
    outlineStyle: 'none',
    boxSizing: 'border-box',
  },
  thSortable: {
    cursor: 'pointer',
    backgroundColor: { default: t.surfaceSunk, [bp.hover]: { default: t.surfaceSunk, ':hover': t.surface2 } },
    color: { default: t.fg3, [bp.hover]: { default: t.fg3, ':hover': t.fg } },
  },
  thSorted: { color: t.fg },
  thFocus: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '-2px', outlineColor: t.focus },
  td: {
    padding: t.sp4,
    borderBlockEndWidth: '1px',
    borderBlockEndStyle: 'solid',
    borderBlockEndColor: t.border,
    outlineStyle: 'none',
    boxSizing: 'border-box',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  tdTable: { whiteSpace: 'nowrap' },
  tdCompact: { paddingBlock: t.sp2 },
  tdFocus: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '-2px', outlineColor: t.focus },
  select: { width: '44px', textAlign: 'center' },
  selectControl: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: '24px', minHeight: '24px' },
  row: { outlineStyle: 'none', backgroundColor: 'transparent' },
  rowAction: { cursor: 'pointer' },
  rowHovered: { backgroundColor: t.surface2 },
  rowSelected: { backgroundColor: t.accentSoft },
  rowFocus: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '-2px', outlineColor: t.focus },
  refreshing: { display: 'block', paddingBlock: t.sp2, color: t.fg3, fontSize: t.fs1 },
  empty: { padding: t.sp8, color: t.fg3, textAlign: 'center' },
  arrow: { display: 'inline-flex', alignItems: 'center', verticalAlign: 'middle', marginInlineStart: t.sp2 },
  headInner: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: t.sp3 },
  headInnerResizable: { minWidth: 0 },
  headText: {},
  headTextResizable: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' },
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
  boxHovered: { borderColor: t.accent, backgroundColor: t.surface2 },
  boxOn: { backgroundColor: t.accent, borderColor: t.accent },
  boxFocus: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '2px', outlineColor: t.focus },
  // Cards: the same grid, restyled. Every row is a card, every cell a line with its column name. The header row stays: its
  // sortable headers and the select-all box become a wrapping row of controls above the cards (an inline header cell
  // flows in one anonymous table cell), and the other headers leave the screen but still name the cells.
  line: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: t.sp3, paddingBlock: t.sp2 },
  toggles: { display: 'flex', flexWrap: 'wrap', gap: t.sp4, paddingBlock: t.sp3 },
  actions: { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: t.sp3 },
  actionsTable: { whiteSpace: 'nowrap' },
  fixedAction: { paddingBlock: 0 },
  wrappedActions: { whiteSpace: 'normal', overflowWrap: 'anywhere' },
  action: { display: 'inline-flex', flexDirection: 'column', alignItems: 'flex-start', gap: t.sp1 },
  denied: { color: t.fg3, fontSize: t.fs1 },
  cardTable: { display: 'block' },
  cardHeader: { display: 'block', marginBlockEnd: t.sp3 },
  cardTh: {
    display: 'inline-flex',
    alignItems: 'center',
    position: 'static',
    width: 'auto',
    height: 'auto',
    minHeight: t.targetMin,
    marginInlineEnd: t.sp3,
    marginBlockEnd: t.sp3,
    whiteSpace: 'normal',
    borderBlockStartWidth: '1px',
    borderBlockEndWidth: '1px',
    borderInlineStartWidth: '1px',
    borderInlineEndWidth: '1px',
    borderBlockStartStyle: 'solid',
    borderBlockEndStyle: 'solid',
    borderInlineStartStyle: 'solid',
    borderInlineEndStyle: 'solid',
    borderBlockStartColor: t.border,
    borderBlockEndColor: t.border,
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
    backgroundColor: t.surface,
    boxShadow: t.shadow1,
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
    borderBlockEndWidth: 0,
    overflow: 'visible',
    overflowWrap: 'anywhere',
  },
  cardTitle: { fontWeight: t.fwEmph, fontSize: t.fs3 },
  cardLabel: { color: t.fg3, fontSize: t.fs1, flexShrink: 0 },
  cardSelect: { width: 'auto', justifyContent: 'flex-start' },
});

// RowActions: one button per action. A denied action stays visible and disabled, and its reason is shown next to it and
// tied to it with aria-describedby, so a person learns why instead of meeting a missing button.
function RowAction({ action }: { action: DataTableRowAction }) {
  const reasonId = useId();
  return (
    <span {...stylex.props(s.action)}>
      <ActionButton small isDisabled={action.deniedReason !== undefined} onPress={action.onPress} aria-describedby={action.deniedReason ? reasonId : undefined}>
        {action.label}
      </ActionButton>
      {action.deniedReason ? (
        <span id={reasonId} {...stylex.props(s.denied)}>
          {action.deniedReason}
        </span>
      ) : null}
    </span>
  );
}

function RowActions({ actions, cards, multiline }: { actions: DataTableRowAction[]; cards: boolean; multiline?: boolean }) {
  return (
    <span {...stylex.props(s.actions, !cards && s.actionsTable, multiline && s.wrappedActions)}>
      {actions.map((action) => (
        <RowAction key={action.id} action={action} />
      ))}
    </span>
  );
}

function SelectBox() {
  return (
    <Checkbox slot="selection" className={stylex.props(s.selectControl).className ?? ''}>
      {({ isSelected, isIndeterminate, isFocusVisible, isHovered }) => (
        <span {...stylex.props(s.box, isHovered && !(isSelected || isIndeterminate) && s.boxHovered, (isSelected || isIndeterminate) && s.boxOn, isFocusVisible && s.boxFocus)}>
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

type RowShape = { id: string; compact: boolean; cards: boolean; action: boolean; height?: number | '100%'; children: ReactNode };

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
  hasMore = false,
  isLoadingMore,
  autoLoadMore = true,
  loadMoreError,
  loadMoreLabels,
  labels,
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
  const scrollable = !isResizable && !virtualized && !cards;
  const scrollFocus = useScrollFocus<HTMLDivElement>(scrollable);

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
  const matched = table.getRowModel().rows;
  // A page shows one slice of the sorted and searched rows; remote data is already the page.
  const requestedIndex = page?.index ?? 0;
  // While rows are still to come, a page beyond them is not wrong yet.
  const settled = !isLoading && !error && !restricted && !hasMore;
  const pageIndex = page && !remote && settled ? localPageIndex(requestedIndex, page.size, matched.length) : requestedIndex;
  const rows = page && !remote ? matched.slice(pageIndex * page.size, (pageIndex + 1) * page.size) : matched;
  const compact = view.density === 'compact';
  const searching = !remote && view.search.trim() !== '' && allHeaders.some((h) => h.column.getCanGlobalFilter());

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
  const variable = !!rowActions;
  const windowLayout = useMemo(() => (virtualized ? (variable ? new ActionLayout() : new TableLayout()) : null), [virtualized, variable]);
  const previous = useRef(rows);
  useEffect(() => {
    previous.current = rows;
  }, [rows]);
  const matchStatus = useRef<HTMLSpanElement>(null);
  const focusNext = (end: HTMLElement | null) => {
    if (!end) return matchStatus.current?.focus();
    const old = new Set(previous.current.map((row) => row.id));
    const index = rows.findIndex((row) => !old.has(row.id));
    const node = tableRef.current;
    if (!node || index < 0) return end.focus();
    const find = () => findRow(node, rows[index].id);
    // The collection commits after the footer. Ask its layout for the offset,
    // including any measured rows above the new page.
    const waiting = () => end.isConnected && end.ownerDocument.activeElement === end.ownerDocument.body;
    requestAnimationFrame(() => {
      if (!waiting()) return;
      const row = find();
      if (row) return row.focus();
      const virtualizer = windowLayout?.virtualizer;
      const target = windowLayout?.getLayoutInfo(rows[index].id);
      if (!virtualizer || !target) return end.focus();
      const rect = virtualizer.visibleRect.copy();
      rect.y = Math.max(0, target.rect.y - HEADING_HEIGHT);
      virtualizer.delegate.setVisibleRect(rect);
      requestAnimationFrame(() => {
        if (waiting()) (find() ?? end).focus();
      });
    });
  };
  const rowIndex = rows.findIndex((r) => r.id === reveal?.id);
  // A row on another local page: the table asks for that page, and the reveal runs again once the page shows it.
  const pageOfRow = page && !remote ? Math.floor(matched.findIndex((r) => r.id === reveal?.id) / page.size) : -1;
  const reveals = useRef({ rowIndex, density: view.density, pageOfRow });
  reveals.current = { rowIndex, density: view.density, pageOfRow };
  const revealId = reveal?.id;
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new seq, id or page asks again; the rest is read through a ref.
  useEffect(() => {
    if (revealId === undefined) return;
    const node = tableRef.current;
    if (!node) return;
    const { pageOfRow: target } = reveals.current;
    if (rowIndex < 0 && target >= 0 && target !== paging.current.page?.index) {
      paging.current.onPageChange?.(target);
      return;
    }
    const find = () => findRow(node, revealId);
    const found = find();
    if (found) {
      found.scrollIntoView?.({ block: 'nearest' });
      return;
    }
    // Not in the DOM yet: React Aria renders the collection after this effect, and a windowed body renders only the rows
    // in view. Move a windowed scroller to the row offset, then look again on the next frame.
    const { rowIndex: index, density } = reveals.current;
    if (index < 0) return;
    // With isResizable the ResizableTableContainer around the grid is the scroller, otherwise the grid itself.
    const scroller = isResizable ? node.parentElement : node;
    if (virtualized && scroller) {
      const target = variable && windowLayout?.virtualizer ? windowLayout.getLayoutInfo(revealId) : null;
      scroller.scrollTop = Math.max(0, target ? target.rect.y - HEADING_HEIGHT : (index - 1) * ROW_HEIGHT[density]);
    }
    const frame = requestAnimationFrame(() => find()?.scrollIntoView?.({ block: 'nearest' }));
    return () => cancelAnimationFrame(frame);
  }, [revealId, reveal?.seq, virtualized, isResizable, rowIndex >= 0, variable, windowLayout]);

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
                stylex.props(
                  s.th,
                  header.column.getCanSort() && s.thSortable,
                  header.column.getIsSorted() && s.thSorted,
                  cards && s.cardTh,
                  cards && !header.column.getCanSort() && s.visuallyHidden,
                  isFocusVisible && s.thFocus,
                ).className ?? ''
              }
            >
              {({ sortDirection }) => (
                <div {...stylex.props(s.headInner, isResizable && !cards && s.headInnerResizable)}>
                  <span {...stylex.props(s.headText, isResizable && !cards && s.headTextResizable)}>
                    {flexRender(header.column.columnDef.header, header.getContext())}
                    {sortDirection ? (
                      <span aria-hidden="true" {...stylex.props(s.arrow)}>
                        <IconGlyph name={sortDirection === 'ascending' ? 'sort-ascending' : 'sort-descending'} size={14} tone="accent" />
                      </span>
                    ) : null}
                  </span>
                  {isResizable && !cards ? <ColumnResizer className={({ isResizing }) => stylex.props(s.resizer, isResizing && s.resizerActive).className ?? ''} /> : null}
                </div>
              )}
            </Column>
          )}
        </Collection>
        {rowActions ? (
          <Column id="__actions" className={stylex.props(s.th, cards && s.visuallyHidden).className ?? ''}>
            {l.actions}
          </Column>
        ) : null}
      </HeaderWithSelection>
      <TableBody renderEmptyState={emptyState} className={stylex.props(cards && s.cardBody).className ?? ''}>
        {/* The rows are cached by item; a change of layout, density, columns or row action renders them again. */}
        <Collection items={rows} dependencies={[cards, compact, headers.map((h) => h.column.id).join(), onRowAction, rowActions, virtualized]}>
          {(row) => {
            const actions = rowActions?.(row.original);
            const multiline = virtualized && actions && (actions.length > 1 || !!actions[0]?.deniedReason);
            return (
              <RowWithSelection
                id={row.id}
                compact={compact}
                cards={cards}
                action={!!onRowAction}
                height={virtualized ? (multiline ? '100%' : ROW_HEIGHT[view.density]) : undefined}
              >
                <Collection items={headers.map((h) => ({ id: `${row.id}:${h.column.id}`, columnId: h.column.id }))}>
                  {({ columnId }) => {
                    const cell = row.getAllCells().find((c) => c.column.id === columnId);
                    const title = columnId === firstId;
                    return (
                      <Cell
                        id={`${row.id}:${columnId}`}
                        className={({ isFocusVisible }) =>
                          stylex.props(
                            s.td,
                            !cards && !isResizable && s.tdTable,
                            compact && s.tdCompact,
                            cards && s.cardCell,
                            cards && title && s.cardTitle,
                            isFocusVisible && s.tdFocus,
                          ).className ?? ''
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
                {actions ? (
                  <Cell
                    id={`${row.id}:__actions`}
                    data-multiline={multiline || undefined}
                    className={
                      stylex.props(s.td, !cards && !isResizable && s.tdTable, compact && s.tdCompact, cards && s.cardCell, virtualized && !multiline && s.fixedAction).className ??
                      ''
                    }
                  >
                    <RowActions actions={actions} cards={cards} multiline={multiline} />
                  </Cell>
                ) : null}
              </RowWithSelection>
            );
          }}
        </Collection>
        {autoLoadMore && onLoadMore && hasMore && !loadMoreError ? <TableLoadMoreItem onLoadMore={onLoadMore} isLoading={isLoadingMore} /> : null}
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
    <span ref={matchStatus} tabIndex={-1} role="status" data-testid="data-table-matching" {...stylex.props(s.refreshing)}>
      {formatMessage(l.matching, { matching: matched.length, total: data.length })}
    </span>
  ) : null;
  // The boxes that hide or show a column: every column but the first in the table's own order, unless it opts out.
  const toggles = columnToggles ? allHeaders.slice(1).filter((h) => (h.column.columnDef as { enableHiding?: boolean }).enableHiding !== false) : [];
  const toggleColumn = (id: string, shown: boolean) =>
    commit({ ...view, columns: { ...view.columns, hidden: shown ? view.columns.hidden.filter((c) => c !== id) : [...view.columns.hidden, id] } });
  const total = remote
    ? totalRows === undefined
      ? ({ state: 'unavailable' } as const)
      : ({ state: 'observed', value: totalRows } as const)
    : ({ state: 'observed', value: matched.length } as const);
  const pageNav =
    page && onPageChange && !restricted ? (
      <Pagination
        window={pageWindow({ page: pageIndex + 1, pageSize: page.size, total, loaded: rows.length })}
        onPrevious={() => onPageChange(Math.max(0, pageIndex - 1))}
        onNext={() => onPageChange(pageIndex + 1)}
        isLoading={isLoading}
      />
    ) : null;
  // aria-busy sits on a wrapper: the React Aria table does not pass the attribute through to its grid.
  // When not cards, resizable or virtualized, that same wrapper bounds horizontal table overflow in a named region.
  const withStatus = (node: ReactNode) => (
    <div aria-busy={isRefreshing || undefined} {...(scrollable ? { ...scrollFocus, role: 'region', 'aria-label': rest['aria-label'], ...stylex.props(s.scroller) } : {})}>
      {freshness ? (
        <div {...stylex.props(s.line)}>
          <FreshnessBadge {...freshness} />
        </div>
      ) : null}
      {coverage ? <PartialBanner coverage={coverage} /> : null}
      {toggles.length && !restricted ? (
        // biome-ignore lint/a11y/useSemanticElements: a fieldset would add a legend box; the group only names the boxes.
        <div role="group" aria-label={l.columns} {...stylex.props(s.toggles)}>
          {toggles.map((h) => (
            <Box key={h.column.id} isSelected={!view.columns.hidden.includes(h.column.id)} onChange={(shown) => toggleColumn(h.column.id, shown)}>
              {flexRender(h.column.columnDef.header, h.getContext())}
            </Box>
          ))}
        </div>
      ) : null}
      {status}
      {matching}
      {restricted ? (
        <p role="status" data-testid="data-table-restricted" {...stylex.props(s.empty)}>
          {typeof restricted === 'string' ? restricted : l.restricted}
        </p>
      ) : (
        node
      )}
      {!restricted && onLoadMore && (rows.length > 0 || loadMoreError || data.length > 0 || !autoLoadMore) ? (
        <LoadMoreFooter
          hasMore={hasMore}
          hasLoadedSuccessfully={rows.length > 0}
          isLoading={isLoadingMore}
          onLoadMore={onLoadMore}
          error={loadMoreError}
          labels={loadMoreLabels}
          focusNext={focusNext}
        />
      ) : null}
      {pageNav}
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
    windowLayout ? (
      <Virtualizer
        layout={windowLayout}
        layoutOptions={{ ...(rowActions ? { estimatedRowHeight: ROW_HEIGHT[view.density] } : { rowHeight: ROW_HEIGHT[view.density] }), headingHeight: HEADING_HEIGHT }}
      >
        {resizable}
      </Virtualizer>
    ) : (
      resizable
    ),
  );
}
