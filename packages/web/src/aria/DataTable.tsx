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
import { type ReactNode, useState } from 'react';
import { Cell, Column, Row, type SortDescriptor, Table, TableBody, TableHeader } from 'react-aria-components';

// DataTable pairs TanStack Table (the headless model: columns, sorted rows) with React Aria Components'
// Table (the accessible grid: role="grid", row and column headers, aria-sort, arrow-key navigation,
// sortable header activation by mouse, touch and keyboard).

export const dataTableFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text },
});

export const columnHelper = <T extends RowData>() => createColumnHelper<typeof dataTableFeatures, T>();
export type DataTableColumns<T extends RowData> = ColumnDef<typeof dataTableFeatures, T>[];

const s = stylex.create({
  table: { width: '100%', borderCollapse: 'collapse', color: t.fg, fontVariantNumeric: 'tabular-nums', outlineStyle: 'none' },
  th: {
    textAlign: 'start',
    height: '34px',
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
  },
  thFocus: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '-2px', outlineColor: t.focus },
  td: { padding: t.sp4, borderBottomWidth: '1px', borderBottomStyle: 'solid', borderBottomColor: t.border, outlineStyle: 'none' },
  tdFocus: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '-2px', outlineColor: t.focus },
  row: { outlineStyle: 'none', backgroundColor: 'transparent' },
  rowHovered: { backgroundColor: t.surface },
  empty: { padding: t.sp8, color: t.fg3, textAlign: 'center' },
  arrow: { marginInlineStart: t.sp3 },
});

export type DataTableProps<T extends RowData> = {
  /** Names the table for assistive technology; required. */
  'aria-label': string;
  data: T[];
  columns: DataTableColumns<T>;
  getRowId: (row: T) => string;
  initialSorting?: SortingState;
  empty?: ReactNode;
};

const noSorting: SortingState = [];

export function DataTable<T extends RowData>({ data, columns, getRowId, initialSorting = noSorting, empty = 'No rows', ...rest }: DataTableProps<T>) {
  const [sorting, setSorting] = useState<SortingState>(initialSorting);
  const table = useTable({
    features: dataTableFeatures,
    columns,
    data,
    getRowId,
    state: { sorting },
    onSortingChange: setSorting,
  });

  const sort = sorting[0];
  const descriptor: SortDescriptor | undefined = sort ? { column: sort.id, direction: sort.desc ? 'descending' : 'ascending' } : undefined;
  const headers = table.getHeaderGroups().flatMap((g) => g.headers);

  return (
    <Table
      aria-label={rest['aria-label']}
      sortDescriptor={descriptor}
      onSortChange={(d) => setSorting([{ id: String(d.column), desc: d.direction === 'descending' }])}
      className={stylex.props(s.table).className ?? ''}
    >
      <TableHeader columns={headers}>
        {(header) => (
          <Column
            id={header.column.id}
            isRowHeader={header.column.id === headers[0]?.column.id}
            allowsSorting={header.column.getCanSort()}
            className={({ isFocusVisible }) => stylex.props(s.th, isFocusVisible && s.thFocus).className ?? ''}
          >
            {({ sortDirection }) => (
              <>
                {flexRender(header.column.columnDef.header, header.getContext())}
                {sortDirection ? (
                  <span aria-hidden="true" {...stylex.props(s.arrow)}>
                    {sortDirection === 'ascending' ? '▲' : '▼'}
                  </span>
                ) : null}
              </>
            )}
          </Column>
        )}
      </TableHeader>
      <TableBody items={table.getRowModel().rows} renderEmptyState={() => <div {...stylex.props(s.empty)}>{empty}</div>}>
        {(row) => (
          <Row id={row.id} columns={row.getAllCells()} className={({ isHovered }) => stylex.props(s.row, isHovered && s.rowHovered).className ?? ''}>
            {(cell) => (
              <Cell id={cell.id} className={({ isFocusVisible }) => stylex.props(s.td, isFocusVisible && s.tdFocus).className ?? ''}>
                {flexRender(cell.column.columnDef.cell, cell.getContext())}
              </Cell>
            )}
          </Row>
        )}
      </TableBody>
    </Table>
  );
}
