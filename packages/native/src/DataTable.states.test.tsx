import { emptyView } from '@moabualruz/rice-ui-core/data';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Keyboard, Platform } from 'react-native';

import { columnHelper, DataTable } from './DataTable';
import { I18nProvider } from './I18nProvider';

// The rest of the AirFVR collection states on native: restricted, partial coverage, the freshness line, row actions with
// denial reasons, pages, column toggles, reveal across pages, the Android keyboard reveal and the position words of a
// row action button on Android.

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
  { id: 'd', name: 'test', status: 'warn', ms: 2210 },
  { id: 'e', name: 'docs', status: 'info', ms: 75 },
];
const h = columnHelper<Run>();
const columns = h.columns([
  h.accessor('name', { header: 'Name', sortFn: 'text', enableGlobalFilter: true }),
  h.accessor('status', { header: 'Status', sortFn: 'text' }),
  h.accessor('ms', { header: 'Duration', enableHiding: false }),
]);
const base = { 'aria-label': 'Runs', data: rows, columns, getRowId: (r: Run) => r.id } as const;

test('restricted shows the reason in place of the rows, as a status', async () => {
  const { rerender } = await render(<DataTable {...base} restricted />);
  expect(screen.getByRole('status')).toHaveTextContent('You do not have access to these rows');
  expect(screen.queryByText('build')).toBeNull();
  await rerender(<DataTable {...base} restricted="Ask a release manager" />);
  expect(screen.getByTestId('data-table-restricted')).toHaveTextContent('Ask a release manager');
});

test('partial coverage puts a banner above the rows; the freshness line words the age', async () => {
  await render(<DataTable {...base} coverage={{ answered: 1, total: 2, missing: ['eu-west'] }} freshness={{ observedAt: 0, now: 10 * 60_000, budgetMs: 5 * 60_000 }} />);
  expect(screen.getByText(/Not answered: eu-west/)).toBeOnTheScreen();
  expect(screen.getByTestId('freshness-stale').props.accessibilityLabel).toMatch(/^Stale, observed 10 minutes ago/);
  expect(screen.getByText('build')).toBeOnTheScreen();
});

test('row actions run, and a denied action is disabled with its reason as its hint, in the table and in cards', async () => {
  const retry = jest.fn();
  const actions = (row: Run) => [
    { id: 'retry', label: 'Retry', onPress: () => retry(row.id) },
    { id: 'delete', label: 'Delete', onPress: () => {}, deniedReason: row.id === 'a' ? 'Only owners delete runs' : undefined },
  ];
  const { rerender } = await render(<DataTable {...base} data={rows.slice(0, 2)} rowActions={actions} />);
  expect(screen.getByText('Actions')).toBeOnTheScreen();
  await fireEvent.press(screen.getByTestId('action-a-retry'));
  expect(retry).toHaveBeenCalledWith('a');
  const denied = screen.getByTestId('action-a-delete');
  expect(denied.props.accessibilityState.disabled).toBe(true);
  expect(denied.props.accessibilityHint).toBe('Only owners delete runs');
  expect(screen.getByText('Only owners delete runs', { includeHiddenElements: true })).toBeTruthy();
  expect(screen.getByTestId('action-b-delete').props.accessibilityState.disabled).toBe(false);
  await rerender(<DataTable {...base} data={rows.slice(0, 2)} rowActions={actions} layout="cards" />);
  expect(screen.getByTestId('action-b-retry')).toBeOnTheScreen();
});

test('a refresh that removes the last local page shows the remaining matches and corrects the page', async () => {
  const onPageChange = jest.fn();
  const props = { ...base, view: { ...emptyView(), search: 'd' }, page: { index: 1, size: 2 }, onPageChange };
  const { rerender } = await render(<DataTable {...props} />);
  expect(screen.getByText('docs')).toBeOnTheScreen();
  expect(onPageChange).not.toHaveBeenCalled();
  await rerender(<DataTable {...props} data={rows.slice(0, -1)} />);
  expect(onPageChange).toHaveBeenCalledWith(0);
  expect(screen.getByText('build')).toBeOnTheScreen();
  expect(screen.getByText('deploy')).toBeOnTheScreen();
  expect(screen.getByText('1 to 2 of 2')).toBeOnTheScreen();
  expect(screen.queryByText('No rows match the search')).toBeNull();
});

test.each([
  { isLoading: true },
  { error: { class: 'unavailable-backend' as const, code: 'offline', message: 'No answer', correlationId: 'r1', retry: { retryable: true } } },
  { restricted: true },
  { hasMore: true, onLoadMore: jest.fn() },
])('rows that are still to come do not change the page: %o', async (state) => {
  const onPageChange = jest.fn();
  const props = { ...base, page: { index: 1, size: 2 }, onPageChange };
  const { rerender } = await render(<DataTable {...props} data={[]} {...state} />);
  await rerender(<DataTable {...props} />);
  expect(onPageChange).not.toHaveBeenCalled();
});

function Paged(props: { search?: string; revealId?: string }) {
  const [index, setIndex] = useState(1);
  return (
    <DataTable
      {...base}
      testID={`page-${index}`}
      view={{ ...emptyView(), search: props.search ?? '' }}
      page={{ index, size: 2 }}
      onPageChange={setIndex}
      {...(props.revealId ? { reveal: { id: props.revealId, seq: 1 } } : {})}
    />
  );
}

test('a page shows its slice with a Pagination below it; a new search asks for the first page', async () => {
  const { rerender } = await render(<Paged />);
  expect(screen.getByText('deploy')).toBeOnTheScreen();
  expect(screen.queryByText('build')).toBeNull();
  expect(screen.getByText('3 to 4 of 5')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Next page' }));
  expect(screen.getByText('docs')).toBeOnTheScreen();
  await rerender(<Paged search="d" />);
  expect(screen.getByTestId('page-0')).toBeOnTheScreen();
});

test('reveal of a row on another page asks for that page, then scrolls to it', async () => {
  scrolls.length = 0;
  await render(<Paged revealId="e" />);
  expect(screen.getByTestId('page-2')).toBeOnTheScreen();
  expect(scrolls).toEqual([{ index: 0, animated: false, viewPosition: 0.3 }]);
});

test('remote pages count with totalRows, or say the total is unknown', async () => {
  const { rerender } = await render(<DataTable {...base} data={rows.slice(0, 2)} processing="remote" page={{ index: 0, size: 2 }} onPageChange={() => {}} totalRows={40} />);
  expect(screen.getByText('1 to 2 of 40')).toBeOnTheScreen();
  await rerender(<DataTable {...base} data={rows.slice(0, 2)} processing="remote" page={{ index: 0, size: 2 }} onPageChange={() => {}} />);
  expect(screen.getByText('1 to 2, total: unknown')).toBeOnTheScreen();
});

test('column toggles hide and show a column; the first column and opted-out ones have none', async () => {
  function Toggled() {
    const [view, setView] = useState(emptyView());
    return <DataTable {...base} columnToggles view={view} onViewChange={setView} />;
  }
  await render(<Toggled />);
  expect(screen.getByLabelText('Columns')).toBeOnTheScreen();
  expect(screen.getAllByRole('checkbox').map((n) => n.props.accessibilityLabel)).toEqual(['Status']);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Status' }));
  expect(screen.queryByRole('columnheader', { name: 'Status' })).toBeNull();
  expect(screen.getByRole('checkbox', { name: 'Status' }).props.accessibilityState.checked).toBe(false);
  await fireEvent.press(screen.getByRole('checkbox', { name: 'Status' }));
  expect(screen.getByRole('columnheader', { name: 'Status' })).toBeOnTheScreen();
});

describe('on Android', () => {
  let os: { restore: () => void };
  beforeEach(() => {
    os = jest.replaceProperty(Platform, 'OS', 'android');
  });
  afterEach(() => os.restore());

  test('a row action button keeps the row and column position words of its cell', async () => {
    await render(<DataTable {...base} onRowAction={() => {}} />);
    expect(screen.getByTestId('open-b').props.accessibilityLabel).toBe('lint, row 3, column 1');
  });

  test('the soft keyboard grows the footer and brings the revealed row back into view', async () => {
    jest.useFakeTimers();
    const listeners: Record<string, (e: { endCoordinates: { height: number } }) => void> = {};
    const add = jest.spyOn(Keyboard, 'addListener').mockImplementation(((name: string, fn: (e: { endCoordinates: { height: number } }) => void) => {
      listeners[name] = fn;
      return { remove: () => {} };
    }) as never);
    scrolls.length = 0;
    await render(<DataTable {...base} reveal={{ id: 'd', seq: 1 }} />);
    expect(scrolls).toEqual([{ index: 3, animated: false, viewPosition: 0.3 }]);
    await act(async () => listeners.keyboardDidShow?.({ endCoordinates: { height: 300 } }));
    expect(screen.getByTestId('keyboard-space')).toHaveStyle({ height: 300 });
    await act(async () => jest.advanceTimersByTime(150));
    expect(scrolls.at(-1)).toEqual({ index: 3, animated: false, viewPosition: 0 });
    await act(async () => listeners.keyboardDidHide?.({ endCoordinates: { height: 0 } }));
    expect(screen.queryByTestId('keyboard-space')).toBeNull();
    add.mockRestore();
    jest.useRealTimers();
  });
});

test('the new words come from the Arabic catalog', async () => {
  await render(
    <I18nProvider locale="ar" messages={{ 'dataTable.restricted': 'لا يمكنك الوصول إلى هذه الصفوف' }}>
      <DataTable {...base} restricted testID="restricted" />
    </I18nProvider>,
  );
  expect(screen.getByText('لا يمكنك الوصول إلى هذه الصفوف')).toBeOnTheScreen();
});
