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
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from './theme';

// DataList is the native table: the same TanStack Table v9 model the web DataTable uses (columns, sorting)
// rendered as a FlashList. Rows use the ARIA table roles React Native maps to the platform accessibility
// APIs; header cells are buttons that sort and announce the sort direction through accessibilityState.

export const dataListFeatures = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text },
});

export const listColumnHelper = <T extends object>() => createColumnHelper<typeof dataListFeatures, T>();
export type DataListColumns<T extends object> = ColumnDef<typeof dataListFeatures, T>[];

export type DataListProps<T extends object> = {
  accessibilityLabel: string;
  // emptyLabel is shown when there are no rows; the English default is replaced by the product's own words.
  emptyLabel?: string;
  data: T[];
  columns: DataListColumns<T>;
  getRowId: (row: T) => string;
  initialSorting?: SortingState;
  testID?: string;
};

const noSorting: SortingState = [];

export function DataList<T extends object>({ data, columns, getRowId, initialSorting = noSorting, accessibilityLabel, emptyLabel = 'No rows', testID }: DataListProps<T>) {
  const t = useTheme();
  const [sorting, setSorting] = useState<SortingState>(initialSorting);
  const table = useTable({ features: dataListFeatures, columns, data, getRowId, state: { sorting }, onSortingChange: setSorting });
  const headers = table.getHeaderGroups().flatMap((g) => g.headers);
  const rows = table.getRowModel().rows;

  return (
    <View role="table" accessibilityLabel={accessibilityLabel} style={styles.fill} testID={testID}>
      <View role="row" style={[styles.row, { borderBottomColor: t.borderStrong, borderBottomWidth: 1 }]}>
        {headers.map((header) => {
          const dir = header.column.getIsSorted();
          const label = String(header.column.columnDef.header ?? header.column.id);
          const sortable = header.column.getCanSort();
          return (
            <Pressable
              key={header.id}
              role="columnheader"
              accessibilityRole={sortable ? 'button' : undefined}
              accessibilityLabel={label}
              accessibilityHint={sortable ? 'Sorts the table by this column' : undefined}
              accessibilityState={{ disabled: !sortable }}
              aria-sort={dir === 'asc' ? 'ascending' : dir === 'desc' ? 'descending' : 'none'}
              disabled={!sortable}
              onPress={header.column.getToggleSortingHandler()}
              style={[styles.cell, { padding: t.sp4, minHeight: 44, justifyContent: 'center' }]}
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
        data={rows}
        keyExtractor={(row) => row.id}
        extraData={sorting}
        renderItem={({ item: row }) => (
          <View role="row" style={[styles.row, { borderBottomColor: t.border, borderBottomWidth: 1 }]}>
            {row.getAllCells().map((cell) => (
              <View key={cell.id} role="cell" style={[styles.cell, { padding: t.sp4 }]}>
                <Text style={{ color: t.fg, fontSize: t.fs2 }}>{String(cell.getValue() ?? '')}</Text>
              </View>
            ))}
          </View>
        )}
        ListEmptyComponent={<Text style={{ color: t.fg3, padding: t.sp8, textAlign: 'center' }}>{emptyLabel}</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  row: { flexDirection: 'row' },
  cell: { flex: 1 },
});
