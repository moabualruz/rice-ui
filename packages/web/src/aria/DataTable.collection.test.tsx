import type { DataTableProps } from '@moabualruz/rice-ui-core/contracts';
import { emptyView } from '@moabualruz/rice-ui-core/data';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ComponentProps } from 'react';
import { afterEach, expect, expectTypeOf, test, vi } from 'vitest';

import { I18nProvider } from '../i18n/I18nProvider';
import { a11yViolations } from '../test/axe';
import { columnHelper, DataTable } from './DataTable';

// The capabilities merged from the AirFVR collection: single selection, opt-in search with a matching status, remote
// processing, row actions, reveal by row id, the card layout for phones, and the kit i18n and RTL contract.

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
  h.accessor('ms', { header: 'Duration (ms)' }),
]);
const base = { 'aria-label': 'Runs', data: rows, columns, getRowId: (r: Run) => r.id } as const;
const rowHeaders = () =>
  within(screen.getByRole('grid'))
    .queryAllByRole('rowheader')
    .map((c) => c.textContent);

// jsdom has no scrollIntoView; the reveal tests spy on this stand-in.
HTMLElement.prototype.scrollIntoView ??= () => {};

afterEach(() => {
  vi.unstubAllGlobals();
});

test('the renderer takes exactly the shared contract props', () => {
  expectTypeOf<ComponentProps<typeof DataTable<Run>>>().toEqualTypeOf<DataTableProps<Run>>();
});

test('single selection selects one row at a time and reports its id', async () => {
  const user = userEvent.setup();
  const onSelectionChange = vi.fn();
  render(<DataTable {...base} selectionMode="single" onSelectionChange={onSelectionChange} />);
  const boxes = within(screen.getByRole('grid')).getAllByRole('checkbox');
  expect(boxes).toHaveLength(3);
  await user.click(boxes[0] as HTMLElement);
  expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['a']));
  await user.click(boxes[2] as HTMLElement);
  expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['c']));
});

test('the search filters only the columns that opt in, and a polite status says how many match', () => {
  const { rerender } = render(<DataTable {...base} view={{ ...emptyView(), search: 'de' }} />);
  expect(rowHeaders()).toEqual(['deploy']);
  expect(screen.getByTestId('data-table-matching')).toHaveTextContent('1 of 3 rows match');
  expect(screen.getByTestId('data-table-matching')).toHaveAttribute('role', 'status');
  // "danger" is a status, and the status column does not opt in.
  rerender(<DataTable {...base} view={{ ...emptyView(), search: 'danger' }} />);
  expect(within(screen.getByRole('grid')).getByText('No rows match the search')).toBeInTheDocument();
});

test('a table whose columns do not opt in ignores the search, as before', () => {
  const plain = h.columns([h.accessor('name', { header: 'Name' }), h.accessor('status', { header: 'Status' })]);
  render(<DataTable {...base} columns={plain} view={{ ...emptyView(), search: 'zzz' }} />);
  expect(rowHeaders()).toEqual(['build', 'lint', 'deploy']);
  expect(screen.queryByTestId('data-table-matching')).toBeNull();
});

test('remote processing shows the rows in the owner order, with the sort indicated but not applied', async () => {
  const user = userEvent.setup();
  const onViewChange = vi.fn();
  render(<DataTable {...base} processing="remote" view={{ ...emptyView(), search: 'zzz', sort: [{ id: 'name', desc: true }] }} onViewChange={onViewChange} />);
  expect(rowHeaders()).toEqual(['build', 'lint', 'deploy']);
  expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute('aria-sort', 'descending');
  await user.click(screen.getByRole('columnheader', { name: /Name/ }));
  expect(onViewChange).toHaveBeenCalledWith(expect.objectContaining({ sort: [{ id: 'name', desc: false }] }));
});

test('a row action opens the row by press and by Enter', async () => {
  const user = userEvent.setup();
  const onRowAction = vi.fn();
  render(<DataTable {...base} onRowAction={onRowAction} />);
  await user.click(screen.getByRole('rowheader', { name: 'lint' }));
  expect(onRowAction).toHaveBeenLastCalledWith('b');
  await user.keyboard('{ArrowDown}{Enter}');
  expect(onRowAction).toHaveBeenLastCalledWith('c');
});

test('reveal scrolls the row with that id into view, and a new seq asks again', async () => {
  const scrolled: string[] = [];
  const spy = vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(function (this: HTMLElement) {
    scrolled.push(this.dataset.rowId ?? '');
  });
  const { rerender } = render(<DataTable {...base} reveal={{ id: 'c', seq: 1 }} />);
  // On mount the rows render after the effect, so the first reveal lands on the next frame.
  await waitFor(() => expect(scrolled).toEqual(['c']));
  rerender(<DataTable {...base} reveal={{ id: 'c', seq: 1 }} />);
  expect(scrolled).toEqual(['c']);
  rerender(<DataTable {...base} reveal={{ id: 'c', seq: 2 }} />);
  expect(scrolled).toEqual(['c', 'c']);
  rerender(<DataTable {...base} reveal={{ id: 'missing', seq: 3 }} />);
  expect(scrolled).toEqual(['c', 'c']);
  spy.mockRestore();
});

test('reveal in a windowed table moves the scroller to a row that is not rendered yet', () => {
  const many = Array.from({ length: 500 }, (_, i) => ({ id: `r${i}`, name: `job-${i}`, status: 'info', ms: i }));
  const spy = vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(() => {});
  render(<DataTable {...base} data={many} height={200} virtualized reveal={{ id: 'r400', seq: 1 }} />);
  expect(screen.getByRole('grid').scrollTop).toBe(399 * 40);
  spy.mockRestore();
});

test('the card layout keeps the grid semantics and shows each value with its column name', async () => {
  const { container } = render(<DataTable {...base} layout="cards" selectionMode="multiple" />);
  const grid = screen.getByRole('grid', { name: 'Runs' });
  expect(within(grid).getAllByRole('columnheader')).toHaveLength(4);
  expect(rowHeaders()).toEqual(['build', 'lint', 'deploy']);
  const cell = within(grid).getByRole('gridcell', { name: /90/ });
  expect(within(cell).getByText('Duration (ms)')).toHaveAttribute('aria-hidden', 'true');
  expect(await a11yViolations(container)).toEqual([]);
});

test('auto becomes cards at phone width and a table above it', () => {
  let listener: (() => void) | undefined;
  const query = { matches: true, addEventListener: (_: string, fn: () => void) => (listener = fn), removeEventListener: vi.fn() };
  vi.stubGlobal('matchMedia', () => query);
  render(<DataTable {...base} layout="auto" />);
  const labelOf = () => within(screen.getByRole('gridcell', { name: /90/ })).queryByText('Duration (ms)');
  expect(labelOf()).not.toBeNull();
  query.matches = false;
  act(() => listener?.());
  expect(labelOf()).toBeNull();
});

const arabic = {
  'dataTable.empty': 'لا توجد صفوف',
  'dataTable.matching': '{matching} من {total} صفوف مطابقة',
  'dataTable.loading': 'جار تحميل الصفوف',
};

test('inside an Arabic provider the table speaks the catalog and its subtree is right to left', async () => {
  const { container, rerender } = render(
    <I18nProvider locale="ar" messages={arabic}>
      <DataTable {...base} data={[]} />
    </I18nProvider>,
  );
  const grid = screen.getByRole('grid', { name: 'Runs' });
  expect(within(grid).getByText('لا توجد صفوف')).toBeInTheDocument();
  expect(grid.closest('[dir]')).toHaveAttribute('dir', 'rtl');
  expect(await a11yViolations(container)).toEqual([]);
  rerender(
    <I18nProvider locale="ar" messages={arabic}>
      <DataTable {...base} view={{ ...emptyView(), search: 'b' }} />
    </I18nProvider>,
  );
  expect(screen.getByTestId('data-table-matching')).toHaveTextContent('1 من 3 صفوف مطابقة');
});

test('a labels prop wins over the catalog and a missing key falls back to English', () => {
  render(
    <I18nProvider locale="ar" messages={arabic}>
      <DataTable {...base} data={[]} labels={{ empty: 'Nothing ran' }} />
      <DataTable {...base} aria-label="Searched" view={{ ...emptyView(), search: 'zzz' }} />
    </I18nProvider>,
  );
  expect(screen.getByText('Nothing ran')).toBeInTheDocument();
  expect(within(screen.getByRole('grid', { name: 'Searched' })).getByText('No rows match the search')).toBeInTheDocument();
});

test('select all and clear all act on the shown rows: rows the search hides keep their selection', async () => {
  const user = userEvent.setup();
  const onSelectionChange = vi.fn();
  render(<DataTable {...base} selectionMode="multiple" selectedIds={new Set(['b'])} onSelectionChange={onSelectionChange} view={{ ...emptyView(), search: 'de' }} />);
  const selectAll = within(screen.getByRole('grid')).getAllByRole('checkbox')[0] as HTMLElement;
  await user.click(selectAll);
  expect(onSelectionChange).toHaveBeenLastCalledWith(new Set(['b', 'c']));
});

test('in cards the sortable headers stay pressable sort controls', async () => {
  const user = userEvent.setup();
  const onViewChange = vi.fn();
  render(<DataTable {...base} layout="cards" onViewChange={onViewChange} />);
  await user.click(screen.getByRole('columnheader', { name: 'Status' }));
  expect(onViewChange).toHaveBeenLastCalledWith(expect.objectContaining({ sort: [{ id: 'status', desc: false }] }));
});

test('single selection names its selection column for assistive technology', async () => {
  const { container } = render(<DataTable {...base} selectionMode="single" labels={{ selection: 'Pick' }} />);
  expect(screen.getByRole('columnheader', { name: 'Pick' })).toBeInTheDocument();
  expect(await a11yViolations(container)).toEqual([]);
});
