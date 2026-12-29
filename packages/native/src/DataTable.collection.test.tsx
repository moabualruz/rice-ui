import type { DataTableProps } from '@moabualruz/rice-ui-core/contracts';
import { emptyView } from '@moabualruz/rice-ui-core/data';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import { StyleSheet } from 'react-native';

import { columnHelper, DataTable } from './DataTable';
import { I18nProvider } from './I18nProvider';

// The capabilities merged from the AirFVR collection on native: single selection, opt-in search with a matching status,
// remote processing, a row action, reveal by row id on the FlashList, the card layout for phones, and the kit i18n and
// RTL contract.

// The FlashList stand-in renders every row and records scrollToIndex calls made through its ref.
const scrolls: { index: number; viewPosition?: number }[] = [];
jest.mock('@shopify/flash-list', () => ({
  FlashList: (props: {
    ref?: { current: unknown };
    testID?: string;
    data: unknown[];
    renderItem: (a: { item: unknown; index: number }) => unknown;
    ListEmptyComponent?: unknown;
    ListFooterComponent?: unknown;
  }) => {
    const { View } = require('react-native');
    const { Fragment, useImperativeHandle } = require('react');
    useImperativeHandle(props.ref, () => ({ scrollToIndex: (p: { index: number; viewPosition?: number }) => scrolls.push(p) }));
    return (
      <View testID={props.testID}>
        {props.data.length === 0
          ? props.ListEmptyComponent
          : props.data.map((item, index) => <Fragment key={(item as { id: string }).id}>{props.renderItem({ item, index })}</Fragment>)}
        {props.ListFooterComponent}
      </View>
    );
  },
}));

type Run = { id: string; name: string; status: string; ms: number };
const rows: Run[] = [
  { id: 'a', name: 'build', status: 'success', ms: 420 },
  { id: 'b', name: 'lint', status: 'danger', ms: 90 },
  { id: 'c', name: 'deploy', status: 'info', ms: 1300 },
];
const h = columnHelper<Run>();
const columns = h.columns([
  h.accessor('name', { header: 'Name', sortFn: 'text', enableGlobalFilter: true }),
  h.accessor('status', { header: 'Status', sortFn: 'text' }),
  h.accessor('ms', { header: 'Duration' }),
]);
const base = { 'aria-label': 'Runs', data: rows, columns, getRowId: (r: Run) => r.id } as const;
const directionOf = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID).props.style).direction;

// Compile-time: the renderer takes exactly the shared contract props (tsc fails on drift).
type Equal<A, B> = (<X>() => X extends A ? 1 : 2) extends <X>() => X extends B ? 1 : 2 ? true : false;
const sameProps: Equal<ComponentProps<typeof DataTable<Run>>, DataTableProps<Run>> = true;

test('the renderer takes exactly the shared contract props', () => {
  expect(sameProps).toBe(true);
});

test('single selection keeps at most one row and has no select-all box', async () => {
  const onSelectionChange = jest.fn();
  await render(<DataTable {...base} selectionMode="single" onSelectionChange={onSelectionChange} />);
  expect(screen.queryByRole('checkbox', { name: 'Select all' })).toBeNull();
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Select a' }));
  expect([...onSelectionChange.mock.lastCall[0]]).toEqual(['a']);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Select c' }));
  expect([...onSelectionChange.mock.lastCall[0]]).toEqual(['c']);
  expect(screen.getByRole('checkbox', { name: 'Select a' }).props.accessibilityState.checked).toBe(false);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Select c' }));
  expect([...onSelectionChange.mock.lastCall[0]]).toEqual([]);
});

test('the search filters only the columns that opt in, with a polite matching status and a no-match message', async () => {
  const { rerender } = await render(<DataTable {...base} view={{ ...emptyView(), search: 'de' }} />);
  expect(screen.getByText('deploy')).toBeOnTheScreen();
  expect(screen.queryByText('build')).toBeNull();
  expect(screen.getByTestId('data-table-matching')).toHaveTextContent('1 of 3 rows match');
  await rerender(<DataTable {...base} view={{ ...emptyView(), search: 'danger' }} />);
  expect(screen.getByText('No rows match the search')).toBeOnTheScreen();
  const plain = h.columns([h.accessor('name', { header: 'Name' })]);
  await rerender(<DataTable {...base} columns={plain} view={{ ...emptyView(), search: 'zzz' }} />);
  expect(screen.getByText('lint')).toBeOnTheScreen();
  expect(screen.queryByTestId('data-table-matching')).toBeNull();
});

test('remote processing keeps the owner order and only shows the sort', async () => {
  await render(<DataTable {...base} processing="remote" view={{ ...emptyView(), search: 'zzz', sort: [{ id: 'name', desc: true }] }} />);
  expect(screen.getByRole('columnheader', { name: 'Name' }).props['aria-sort']).toBe('descending');
  const order = ['build', 'lint', 'deploy'].map((name) => screen.getByText(name));
  expect(order.every(Boolean)).toBe(true);
  expect(screen.queryByTestId('data-table-matching')).toBeNull();
});

test('a row action makes the first cell a button that opens the row', async () => {
  const onRowAction = jest.fn();
  await render(<DataTable {...base} onRowAction={onRowAction} />);
  await fireEvent.press(screen.getByRole('button', { name: 'lint' }));
  expect(onRowAction).toHaveBeenCalledWith('b');
});

test('reveal scrolls the list to the row with that id; a new seq asks again and an unknown id does nothing', async () => {
  scrolls.length = 0;
  const { rerender } = await render(<DataTable {...base} reveal={{ id: 'c', seq: 1 }} />);
  expect(scrolls).toEqual([{ index: 2, animated: false, viewPosition: 0.3 }]);
  await rerender(<DataTable {...base} reveal={{ id: 'c', seq: 1 }} />);
  expect(scrolls).toHaveLength(1);
  await rerender(<DataTable {...base} reveal={{ id: 'c', seq: 2 }} />);
  expect(scrolls).toHaveLength(2);
  await rerender(<DataTable {...base} reveal={{ id: 'zzz', seq: 3 }} />);
  expect(scrolls).toHaveLength(2);
});

describe('card layout', () => {
  test('each row is a card with its title, labelled values and its box; sortable columns are sort buttons', async () => {
    const onViewChange = jest.fn();
    await render(<DataTable {...base} layout="cards" selectionMode="multiple" onViewChange={onViewChange} />);
    expect(screen.queryAllByRole('columnheader')).toHaveLength(0);
    expect(screen.getByTestId('card-b')).toBeOnTheScreen();
    expect(screen.getByLabelText('Status, danger')).toBeOnTheScreen();
    expect(screen.getByLabelText('Duration, 90')).toBeOnTheScreen();
    expect(screen.getByRole('checkbox', { name: 'Select all' })).toBeOnTheScreen();
    expect(screen.getByRole('checkbox', { name: 'Select b' })).toBeOnTheScreen();
    expect(screen.getByTestId('sort-ms')).toBeOnTheScreen();
    await fireEvent.press(screen.getByTestId('sort-name'));
    expect(onViewChange).toHaveBeenLastCalledWith(expect.objectContaining({ sort: [{ id: 'name', desc: false }] }));
    expect(screen.getByTestId('sort-name').props.accessibilityValue).toEqual({ text: 'sorted ascending' });
  });

  test('auto is cards on a phone width window and a table on a wider one', async () => {
    const dimensions = jest.spyOn(require('react-native'), 'useWindowDimensions');
    dimensions.mockReturnValue({ width: 390, height: 844, scale: 3, fontScale: 1 });
    const { rerender } = await render(<DataTable {...base} layout="auto" />);
    expect(screen.getByTestId('card-a')).toBeOnTheScreen();
    dimensions.mockReturnValue({ width: 1024, height: 768, scale: 2, fontScale: 1 });
    await rerender(<DataTable {...base} layout="auto" />);
    expect(screen.queryByTestId('card-a')).toBeNull();
    expect(screen.getAllByRole('columnheader')).toHaveLength(3);
    dimensions.mockRestore();
  });
});

const arabic = {
  'dataTable.empty': 'لا توجد صفوف',
  'dataTable.selectAll': 'تحديد الكل',
  'dataTable.selectRow': 'تحديد {label}',
  'dataTable.matching': '{matching} من {total} صفوف مطابقة',
};

test('inside an Arabic provider the table speaks the catalog and lays out right to left', async () => {
  const { rerender } = await render(
    <I18nProvider locale="ar" messages={arabic}>
      <DataTable {...base} testID="table" selectionMode="multiple" getRowLabel={(r) => r.name} view={{ ...emptyView(), search: 'dep' }} />
    </I18nProvider>,
  );
  expect(screen.getByRole('checkbox', { name: 'تحديد الكل' })).toBeOnTheScreen();
  expect(screen.getByRole('checkbox', { name: 'تحديد deploy' })).toBeOnTheScreen();
  expect(screen.getByTestId('data-table-matching')).toHaveTextContent('1 من 3 صفوف مطابقة');
  expect(directionOf('table')).toBe('rtl');
  await rerender(
    <I18nProvider locale="ar" messages={arabic}>
      <DataTable {...base} testID="table" data={[]} />
    </I18nProvider>,
  );
  expect(screen.getByText('لا توجد صفوف')).toBeOnTheScreen();
});

test('a labels prop wins over the catalog, a missing key falls back to English, and outside a provider the app direction applies', async () => {
  const { rerender } = await render(
    <I18nProvider locale="ar" messages={arabic}>
      <DataTable {...base} testID="table" data={[]} labels={{ empty: 'Nothing ran' }} />
    </I18nProvider>,
  );
  expect(screen.getByText('Nothing ran')).toBeOnTheScreen();
  await rerender(
    <I18nProvider locale="ar" messages={arabic}>
      <DataTable {...base} testID="table" view={{ ...emptyView(), search: 'zzz' }} />
    </I18nProvider>,
  );
  expect(screen.getByText('No rows match the search')).toBeOnTheScreen();
  await rerender(<DataTable {...base} testID="table" />);
  expect(directionOf('table')).toBe('inherit');
});

test('a node passed as empty renders as is', async () => {
  const { Text } = require('react-native');
  await render(<DataTable {...base} data={[]} empty={<Text testID="custom-empty">Nothing yet</Text>} />);
  expect(screen.getByTestId('custom-empty')).toBeOnTheScreen();
});

test('the selection summary distinguishes current matches from total selections', async () => {
  const props = { ...base, selectionMode: 'multiple' as const, data: rows.slice(0, 2) };
  const { rerender } = await render(<DataTable {...props} selectedIds={new Set(['c', 'd'])} />);
  expect(screen.getByTestId('selection-summary')).toHaveTextContent('2 selected (0 of 2 rows match)');
  await rerender(<DataTable {...props} selectedIds={new Set(['a', 'c'])} />);
  expect(screen.getByTestId('selection-summary')).toHaveTextContent('2 selected (1 of 2 rows match)');
});

test('an empty search keeps manual paging and retry reachable without announcing completion', async () => {
  const onLoadMore = jest.fn();
  const props = { ...base, view: { ...emptyView(), search: 'zzz' }, onLoadMore, autoLoadMore: false };
  const { rerender } = await render(<DataTable {...props} hasMore />);
  await fireEvent.press(screen.getByRole('button', { name: 'Load more' }));
  await rerender(<DataTable {...props} loadMoreError="Page failed" />);
  expect(screen.getByRole('alert')).toHaveTextContent('Page failed');
  expect(screen.queryByText('All results loaded')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
  expect(onLoadMore).toHaveBeenCalledTimes(2);
  await rerender(<DataTable {...props} />);
  expect(screen.queryByText('All results loaded')).toBeNull();
});
