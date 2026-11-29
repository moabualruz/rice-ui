import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo, Platform } from 'react-native';

import { cellLabel, columnHelper, DataTable } from './DataTable';

// The FlashList stand-in keeps the props the component passes, so a test can report a viewable range the way
// the real list does while scrolling.
type Reported = { onViewableItemsChanged?: (info: { viewableItems: { index: number | null }[] }) => void };
const reported: Reported = {};
jest.mock('@shopify/flash-list', () => ({
  FlashList: (props: { data: unknown[]; renderItem: (a: { item: unknown; index: number }) => unknown; onViewableItemsChanged: Reported['onViewableItemsChanged'] }) => {
    const { View } = require('react-native');
    const { Fragment } = require('react');
    reported.onViewableItemsChanged = props.onViewableItemsChanged;
    return (
      <View>
        {props.data.map((item, index) => (
          <Fragment key={(item as { id: string }).id}>{props.renderItem({ item, index })}</Fragment>
        ))}
      </View>
    );
  },
}));

type Run = { id: string; name: string; ms: number };
const rows: Run[] = Array.from({ length: 10 }, (_, i) => ({ id: `r${i}`, name: `job-${i}`, ms: i * 10 }));
const h = columnHelper<Run>();
const columns = h.columns([h.accessor('name', { header: 'Name', sortFn: 'text' }), h.accessor('ms', { header: 'Duration' })]);
type Host = { props: Record<string, unknown>; parent: Host | null };
// view climbs from a cell's text to the row element that carries the accessibility flags.
const view = (name: string) => {
  let node: Host | null = screen.getByText(name, { includeHiddenElements: true }) as unknown as Host;
  while (node && node.props.role !== 'row') node = node.parent;
  if (!node) throw new Error(`no row above ${name}`);
  return node;
};

const cellOf = (node: Host) => {
  let n = node;
  while (n.props.role !== 'cell') n = n.parent as Host;
  return n;
};

describe('on Android', () => {
  let os: { restore: () => void };
  beforeEach(() => {
    os = jest.replaceProperty(Platform, 'OS', 'android');
  });
  afterEach(() => os.restore());

  test('a cell is the focus stop and names its row (the header is row 1) and its column', async () => {
    await render(<DataTable accessibilityLabel="Runs" data={rows} columns={columns} getRowId={(r) => r.id} />);
    const cell = cellOf(screen.getByLabelText('job-3, row 5, column 1') as unknown as Host);
    expect(cell.props.accessible).toBe(true);
    expect(screen.getByLabelText('30, column 2')).toBeTruthy();
    expect(screen.getByLabelText('job-0, row 2, column 1')).toBeTruthy();
  });

  test('the words come from the labels prop', async () => {
    await render(<DataTable accessibilityLabel="Runs" data={rows} columns={columns} getRowId={(r) => r.id} labels={{ row: (n) => `Zeile ${n}`, column: (n) => `Spalte ${n}` }} />);
    expect(screen.getByLabelText('job-1, Zeile 3, Spalte 1')).toBeTruthy();
    expect(screen.getByLabelText('10, Spalte 2')).toBeTruthy();
  });
});

test('on other platforms the cell stays a plain container around its text', async () => {
  await render(<DataTable accessibilityLabel="Runs" data={rows} columns={columns} getRowId={(r) => r.id} />);
  const cell = cellOf(screen.getByText('job-3') as unknown as Host);
  expect(cell.props.accessibilityLabel).toBeUndefined();
  expect(cell.props.accessible).toBeUndefined();
});

test('a column header carries the heading flag TalkBack speaks', async () => {
  await render(<DataTable accessibilityLabel="Runs" data={rows} columns={columns} getRowId={(r) => r.id} />);
  expect(screen.getByRole('columnheader', { name: 'Duration' }).props.accessibilityCollectionItem).toEqual({
    rowIndex: 0,
    rowSpan: 1,
    columnIndex: 1,
    columnSpan: 1,
    heading: true,
  });
});

test('cellLabel puts the row on the first cell only', () => {
  const words = { row: (n: number) => `r${n}`, column: (n: number) => `c${n}` };
  expect(cellLabel('a', 7, 0, words)).toBe('a, r7, c1');
  expect(cellLabel('b', 7, 2, words)).toBe('b, c3');
});

test('a sorted header exposes its direction as its accessibility value and a change is announced once', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  await render(<DataTable accessibilityLabel="Runs" data={rows} columns={columns} getRowId={(r) => r.id} />);
  expect(announce).not.toHaveBeenCalled();
  expect(screen.getByRole('columnheader', { name: 'Name' }).props.accessibilityValue?.text).toBeUndefined();
  await fireEvent.press(screen.getByRole('columnheader', { name: 'Name' }));
  expect(screen.getByRole('columnheader', { name: 'Name' }).props.accessibilityValue).toEqual({ text: 'sorted ascending' });
  expect(announce).toHaveBeenCalledTimes(1);
  expect(announce).toHaveBeenLastCalledWith('Sorted by Name, sorted ascending');
  await fireEvent.press(screen.getByRole('columnheader', { name: 'Name' }));
  expect(screen.getByRole('columnheader', { name: 'Name' }).props.accessibilityValue).toEqual({ text: 'sorted descending' });
  expect(announce).toHaveBeenLastCalledWith('Sorted by Name, sorted descending');
  announce.mockRestore();
});

test('the spoken words come from the labels prop', async () => {
  const announce = jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockImplementation(() => {});
  await render(
    <DataTable
      accessibilityLabel="Runs"
      data={rows}
      columns={columns}
      getRowId={(r) => r.id}
      labels={{ ascending: 'aufsteigend', sortHint: 'Sortiert nach dieser Spalte', announceSorted: (c, d) => `${c}: ${d}` }}
    />,
  );
  expect(screen.getByRole('columnheader', { name: 'Name' }).props.accessibilityHint).toBe('Sortiert nach dieser Spalte');
  await fireEvent.press(screen.getByRole('columnheader', { name: 'Name' }));
  expect(announce).toHaveBeenLastCalledWith('Name: aufsteigend');
  announce.mockRestore();
});

test('rows outside the viewable range, with one row of margin, are hidden from assistive technology', async () => {
  await render(<DataTable accessibilityLabel="Runs" data={rows} columns={columns} getRowId={(r) => r.id} />);
  // Before the list reports a range nothing is hidden.
  expect(view('job-0').props.accessibilityElementsHidden).toBe(false);
  await act(async () => reported.onViewableItemsChanged?.({ viewableItems: [{ index: 4 }, { index: 5 }, { index: 6 }] }));
  const hiddenFlags = rows.map((r) => view(r.name).props.accessibilityElementsHidden);
  // visible 4..6, margin 3 and 7
  expect(hiddenFlags).toEqual([true, true, true, false, false, false, false, false, true, true]);
  expect(view('job-0').props.importantForAccessibility).toBe('no-hide-descendants');
  expect(view('job-5').props.importantForAccessibility).toBe('auto');
  // Scrolling back reveals the first rows again.
  await act(async () => reported.onViewableItemsChanged?.({ viewableItems: [{ index: 0 }, { index: 1 }] }));
  expect(view('job-0').props.accessibilityElementsHidden).toBe(false);
  expect(view('job-4').props.accessibilityElementsHidden).toBe(true);
  // An empty report keeps the last range.
  await act(async () => reported.onViewableItemsChanged?.({ viewableItems: [] }));
  expect(view('job-0').props.accessibilityElementsHidden).toBe(false);
});
