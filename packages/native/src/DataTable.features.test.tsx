import { type ApiError, emptyView, type ViewState } from '@moabualruz/rice-ui-core/data';
import { fireEvent, render, screen } from '@testing-library/react-native';

import { columnHelper, DataTable } from './DataTable';

type Run = { id: string; name: string; status: string; ms: number };
const rows: Run[] = [
  { id: 'a', name: 'build', status: 'success', ms: 420 },
  { id: 'b', name: 'lint', status: 'danger', ms: 90 },
  { id: 'c', name: 'deploy', status: 'info', ms: 1300 },
];
const h = columnHelper<Run>();
const columns = h.columns([
  h.accessor('name', { header: 'Name', sortFn: 'text' }),
  h.accessor('status', { header: 'Status', sortFn: 'text' }),
  h.accessor('ms', { header: 'Duration' }),
]);
const base = { 'aria-label': 'Runs', data: rows, columns, getRowId: (r: Run) => r.id } as const;

const headerNames = () => screen.getAllByRole('columnheader').map((n) => n.props.accessibilityLabel);

describe('view', () => {
  test('hidden columns and the column order come from the view', async () => {
    const view: ViewState = { ...emptyView(), columns: { order: ['ms', 'name'], hidden: ['status'], widths: {} } };
    await render(<DataTable {...base} view={view} />);
    expect(headerNames()).toEqual(['Duration', 'Name']);
    expect(screen.queryByText('success')).toBeNull();
    expect(screen.getByText('420')).toBeOnTheScreen();
  });

  test('pressing a header reports a new view with the sort and keeps the rest; an uncontrolled list keeps its own', async () => {
    const onViewChange = jest.fn();
    const view: ViewState = { ...emptyView(), density: 'compact', search: 'x' };
    const { rerender } = await render(<DataTable {...base} view={view} onViewChange={onViewChange} />);
    await fireEvent.press(screen.getByRole('columnheader', { name: 'Name' }));
    expect(onViewChange).toHaveBeenCalledWith({ ...view, sort: [{ id: 'name', desc: false }] });
    await rerender(<DataTable key="own" {...base} defaultView={{ ...emptyView(), sort: [{ id: 'ms', desc: true }] }} />);
    expect(screen.getByRole('columnheader', { name: 'Duration' }).props['aria-sort']).toBe('descending');
    await fireEvent.press(screen.getByRole('columnheader', { name: 'Name' }));
    expect(screen.getByRole('columnheader', { name: 'Name' }).props['aria-sort']).toBe('ascending');
  });
});

describe('selection', () => {
  test('multiple selection adds a select-all box and a box per row with their state, and reports the ids', async () => {
    const onSelectionChange = jest.fn();
    await render(<DataTable {...base} selectionMode="multiple" onSelectionChange={onSelectionChange} />);
    expect(screen.getByTestId('selection-summary')).toHaveTextContent('None selected');
    const all = screen.getByRole('checkbox', { name: 'Select all' });
    expect(all.props.accessibilityState.checked).toBe(false);
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Select a' }));
    expect([...onSelectionChange.mock.lastCall[0]]).toEqual(['a']);
    expect(screen.getByRole('checkbox', { name: 'Select a' }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByRole('checkbox', { name: 'Select all' }).props.accessibilityState.checked).toBe('mixed');
    expect(screen.getByTestId('selection-summary')).toHaveTextContent('1 selected');
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Select all' }));
    expect([...onSelectionChange.mock.lastCall[0]].sort()).toEqual(['a', 'b', 'c']);
    expect(screen.getByTestId('selection-summary')).toHaveTextContent('All 3 rows selected');
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Select all' }));
    expect([...onSelectionChange.mock.lastCall[0]]).toEqual([]);
  });

  test('a controlled selection is shown, all loaded rows never claim all rows while more exist, and the words are replaceable', async () => {
    await render(<DataTable {...base} selectionMode="multiple" selectedIds={new Set(['a', 'b', 'c'])} hasMore labels={{ selectAll: 'Alle', selectRow: 'Waehle {label}' }} />);
    expect(screen.getByTestId('selection-summary')).toHaveTextContent('All 3 loaded rows selected');
    expect(screen.getByRole('checkbox', { name: 'Alle' }).props.accessibilityState.checked).toBe(true);
    expect(screen.getByRole('checkbox', { name: 'Waehle b' }).props.accessibilityState.checked).toBe(true);
  });

  test('getRowLabel names a row to a screen reader instead of its id', async () => {
    await render(<DataTable {...base} selectionMode="multiple" getRowLabel={(r) => r.name} />);
    expect(screen.getByRole('checkbox', { name: 'Select build' })).toBeOnTheScreen();
  });

  test('without selection mode there are no boxes', async () => {
    await render(<DataTable {...base} />);
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByTestId('selection-summary')).toBeNull();
  });
});

describe('refresh and load more', () => {
  test('the refresh control is wired to onRefresh and isRefreshing', async () => {
    const onRefresh = jest.fn();
    const { rerender } = await render(<DataTable {...base} onRefresh={onRefresh} isRefreshing={false} />);
    const control = () => screen.getByTestId('data-list-scroll').props.refreshControl.props;
    expect(control().refreshing).toBe(false);
    expect(control().onRefresh).toBe(onRefresh);
    await rerender(<DataTable {...base} onRefresh={onRefresh} isRefreshing />);
    expect(control().refreshing).toBe(true);
  });

  test('the footer offers Load more as a button, and reaching the end asks for more once unless loading or failed', async () => {
    const onLoadMore = jest.fn();
    const { rerender } = await render(<DataTable {...base} onLoadMore={onLoadMore} hasMore />);
    // A short list is already at its end, so the list asks once as it mounts; count from there.
    onLoadMore.mockClear();
    await fireEvent.press(screen.getByRole('button', { name: 'Load more' }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
    const reach = () => screen.getByTestId('data-list-scroll').props.onEndReached();
    reach();
    expect(onLoadMore).toHaveBeenCalledTimes(2);
    await rerender(<DataTable {...base} onLoadMore={onLoadMore} hasMore isLoadingMore />);
    reach();
    await rerender(<DataTable {...base} onLoadMore={onLoadMore} hasMore loadMoreError="The page could not be loaded." />);
    reach();
    expect(onLoadMore).toHaveBeenCalledTimes(2);
    expect(screen.getByText('The page could not be loaded.')).toBeOnTheScreen();
    await rerender(<DataTable {...base} onLoadMore={onLoadMore} hasMore autoLoadMore={false} />);
    onLoadMore.mockClear();
    reach();
    expect(onLoadMore).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Load more' }));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
    onLoadMore.mockClear();
    await rerender(<DataTable {...base} onLoadMore={onLoadMore} hasMore={false} />);
    reach();
    expect(onLoadMore).not.toHaveBeenCalled();
    expect(screen.getByText('All results loaded')).toBeOnTheScreen();
  });

  test('the footer needs onLoadMore and stays hidden before the first automatic page', async () => {
    const { rerender } = await render(<DataTable {...base} />);
    expect(screen.queryByTestId('load-more')).toBeNull();
    await rerender(<DataTable {...base} data={[]} onLoadMore={() => {}} hasMore />);
    expect(screen.queryByTestId('load-more')).toBeNull();
    await rerender(<DataTable {...base} data={[]} onLoadMore={() => {}} hasMore autoLoadMore={false} />);
    expect(screen.getByRole('button', { name: 'Load more' })).toBeTruthy();
  });
});

describe('standard states', () => {
  test('loading shows a skeleton status, an error shows the API error with retry, empty shows the empty label', async () => {
    const retry = jest.fn();
    const error: ApiError = { class: 'unavailable-backend', code: 'index-offline', message: 'The index did not answer.', correlationId: 'req-1', retry: { retryable: true } };
    const { rerender } = await render(<DataTable {...base} data={[]} isLoading />);
    expect(screen.getByRole('status', { name: 'Loading rows' })).toBeOnTheScreen();
    await rerender(<DataTable {...base} data={[]} error={error} onRetry={retry} />);
    expect(screen.getByText('The index did not answer.')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
    await rerender(<DataTable {...base} data={[]} empty="Nothing ran" />);
    expect(screen.getByText('Nothing ran')).toBeOnTheScreen();
  });
});
