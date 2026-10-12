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
import { useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Pressable, StyleSheet, Text, View, type ViewToken } from 'react-native';

import { useTheme } from './theme.tsx';

// Accessibility decisions (ticket rice-ui-v1/01 defects, verified with TalkBack and VoiceOver in the playground):
// - Android: the table carries accessibilityCollection and every header and body cell accessibilityCollectionItem
//   (Android only; React Native passes them to AccessibilityNodeInfo CollectionInfo and CollectionItemInfo), so
//   TalkBack can state row and column. React Native types do not declare them, hence the plain objects below.
// - Sort state: neither platform has a sort trait, so a sorted header exposes it as its accessibility value
//   ("sorted ascending") and the change is announced once through AccessibilityInfo.
// - FlashList keeps recycled and pre-rendered rows mounted. Rows outside the viewable range, with one row of
//   margin on each side so the screen reader can still move on and scroll the list, are hidden from
//   assistive technology; otherwise VoiceOver reaches off-screen rows before the visible ones.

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

export type DataListLabels = {
  sortHint: string;
  ascending: string;
  descending: string;
  // announceSorted is spoken after a header press; unsorted when the sort was cleared.
  announceSorted: (column: string, direction: string) => string;
  announceUnsorted: string;
};

export const defaultDataListLabels: DataListLabels = {
  sortHint: 'Sorts the table by this column',
  ascending: 'sorted ascending',
  descending: 'sorted descending',
  announceSorted: (column, direction) => `Sorted by ${column}, ${direction}`,
  announceUnsorted: 'Sorting cleared',
};

export type DataListProps<T extends object> = {
  accessibilityLabel: string;
  // emptyLabel is shown when there are no rows; the English default is replaced by the product's own words.
  emptyLabel?: string;
  data: T[];
  columns: DataListColumns<T>;
  getRowId: (row: T) => string;
  initialSorting?: SortingState;
  // labels replaces the English words spoken for the sort state; products pass their own translations.
  labels?: Partial<DataListLabels>;
  testID?: string;
};

const noSorting: SortingState = [];
const viewability = { itemVisiblePercentThreshold: 1 };

// Android-only props that React Native forwards but its TypeScript types do not declare.
const collection = (rowCount: number, columnCount: number) => ({ accessibilityCollection: { rowCount, columnCount, hierarchical: false } }) as Record<string, unknown>;
const collectionItem = (rowIndex: number, columnIndex: number, heading = false) =>
  ({ accessibilityCollectionItem: { rowIndex, rowSpan: 1, columnIndex, columnSpan: 1, heading } }) as Record<string, unknown>;

export function DataList<T extends object>({ data, columns, getRowId, initialSorting = noSorting, accessibilityLabel, emptyLabel = 'No rows', labels, testID }: DataListProps<T>) {
  const t = useTheme();
  const words: DataListLabels = { ...defaultDataListLabels, ...labels };
  const [sorting, setSorting] = useState<SortingState>(initialSorting);
  const table = useTable({ features: dataListFeatures, columns, data, getRowId, state: { sorting }, onSortingChange: setSorting });
  const headers = table.getHeaderGroups().flatMap((g) => g.headers);
  const rows = table.getRowModel().rows;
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
    <View role="table" accessibilityLabel={accessibilityLabel} style={styles.fill} testID={testID} {...collection(rows.length + 1, headers.length)}>
      <View role="row" style={[styles.row, { borderBottomColor: t.borderStrong, borderBottomWidth: 1 }]}>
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
              style={[styles.cell, { padding: t.sp4, minHeight: 44, justifyContent: 'center' }]}
              {...collectionItem(0, column, true)}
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
        extraData={{ sorting, range }}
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
              {row.getAllCells().map((cell, column) => (
                <View key={cell.id} role="cell" style={[styles.cell, { padding: t.sp4 }]} {...collectionItem(index + 1, column)}>
                  <Text style={{ color: t.fg, fontSize: t.fs2 }}>{String(cell.getValue() ?? '')}</Text>
                </View>
              ))}
            </View>
          );
        }}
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
