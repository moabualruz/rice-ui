import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';

import { a11yViolations } from '../test/axe';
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
  h.accessor('ms', { header: 'Duration (ms)', cell: (c) => `${c.getValue()} ms` }),
  h.display({ id: 'actions', header: 'Actions', cell: () => 'open', enableSorting: false }),
]);

const names = () =>
  within(screen.getByRole('grid'))
    .getAllByRole('rowheader')
    .map((c) => c.textContent);

test('it is a grid named for assistive technology with column headers, a row header per row and the cell values', () => {
  render(<DataTable aria-label="Runs" data={rows} columns={columns} getRowId={(r) => r.id} />);
  const grid = screen.getByRole('grid', { name: 'Runs' });
  expect(
    within(grid)
      .getAllByRole('columnheader')
      .map((c) => c.textContent),
  ).toEqual(['Name', 'Status', 'Duration (ms)', 'Actions']);
  expect(names()).toEqual(['build', 'lint', 'deploy']);
  expect(within(grid).getByRole('gridcell', { name: '1300 ms' })).toBeInTheDocument();
  expect(within(grid).getAllByRole('row')).toHaveLength(4);
});

test('clicking a sortable header sorts via TanStack Table and exposes aria-sort; a second click reverses', async () => {
  const user = userEvent.setup();
  render(<DataTable aria-label="Runs" data={rows} columns={columns} getRowId={(r) => r.id} />);
  const name = screen.getByRole('columnheader', { name: 'Name' });
  expect(name).not.toHaveAttribute('aria-sort', 'ascending');
  await user.click(name);
  expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute('aria-sort', 'ascending');
  expect(names()).toEqual(['build', 'deploy', 'lint']);
  await user.click(screen.getByRole('columnheader', { name: /Name/ }));
  expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute('aria-sort', 'descending');
  expect(names()).toEqual(['lint', 'deploy', 'build']);
});

test('the keyboard activates a sortable header, and a non-sortable column does not sort', async () => {
  const user = userEvent.setup();
  render(<DataTable aria-label="Runs" data={rows} columns={columns} getRowId={(r) => r.id} initialSorting={[{ id: 'ms', desc: true }]} />);
  expect(names()).toEqual(['deploy', 'build', 'lint']);
  await user.tab();
  await user.keyboard('{ArrowUp}');
  await user.keyboard('{Enter}');
  expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute('aria-sort', 'ascending');
  expect(screen.getByRole('columnheader', { name: 'Actions' })).not.toHaveAttribute('aria-sort', 'ascending');
});

test('an empty table renders the empty state inside the grid', () => {
  render(<DataTable aria-label="Runs" data={[]} columns={columns} getRowId={(r) => r.id} empty="Nothing ran" />);
  expect(within(screen.getByRole('grid')).getByText('Nothing ran')).toBeInTheDocument();
});

test('axe finds no violations in the sorted table', async () => {
  const user = userEvent.setup();
  render(<DataTable aria-label="Runs" data={rows} columns={columns} getRowId={(r) => r.id} />);
  await user.click(screen.getByRole('columnheader', { name: 'Status' }));
  expect(await a11yViolations()).toEqual([]);
});

test('non-resizable table headers and row actions omit resizable clipping and apply table action classes', () => {
  const { rerender } = render(
    <DataTable
      aria-label="Runs"
      data={rows}
      columns={columns}
      getRowId={(r) => r.id}
      rowActions={() => [
        { id: 'rotate', label: 'Rotate', onPress: () => {} },
        { id: 'revoke', label: 'Revoke', onPress: () => {} },
      ]}
    />,
  );
  const tableHeader = screen.getByRole('columnheader', { name: 'Duration (ms)' });
  const tableHeaderText = tableHeader.querySelector('span')?.className ?? '';
  const tableActionsClass = screen.getAllByRole('button', { name: 'Rotate' })[0]?.parentElement?.parentElement?.className ?? '';
  const tableCellClass = within(screen.getByRole('grid')).getByRole('gridcell', { name: '1300 ms' }).className;
  rerender(
    <DataTable
      aria-label="Runs"
      data={rows}
      columns={columns}
      getRowId={(r) => r.id}
      isResizable
      layout="cards"
      rowActions={() => [{ id: 'rotate', label: 'Rotate', onPress: () => {} }]}
    />,
  );
  const cardsActionsClass = screen.getAllByRole('button', { name: 'Rotate' })[0]?.parentElement?.parentElement?.className ?? '';
  expect(tableActionsClass).not.toEqual(cardsActionsClass);

  rerender(<DataTable aria-label="Runs" data={rows} columns={columns} getRowId={(r) => r.id} isResizable />);
  const resizableHeaderText = screen.getByRole('columnheader', { name: /Duration \(ms\)/ }).querySelector('span')?.className ?? '';
  expect(tableHeaderText).not.toEqual(resizableHeaderText);
  const resizableCellClass = within(screen.getByRole('grid')).getByRole('gridcell', { name: '1300 ms' }).className;
  expect(tableCellClass).not.toEqual(resizableCellClass);
});

test('scrollable region enters the tab order when its table content overflows horizontally', () => {
  const originalScrollWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollWidth');
  const originalClientWidth = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'clientWidth');
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, get: () => 900 });
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => 360 });
  try {
    const { unmount } = render(<DataTable aria-label="Runs" data={rows} columns={columns} getRowId={(r) => r.id} />);
    expect(screen.getByRole('region', { name: 'Runs' })).toHaveAttribute('tabindex', '0');
    unmount();
    const { rerender } = render(<DataTable aria-label="Runs" data={rows} columns={columns} getRowId={(r) => r.id} layout="cards" />);
    rerender(<DataTable aria-label="Runs" data={rows} columns={columns} getRowId={(r) => r.id} layout="table" />);
    expect(screen.getByRole('region', { name: 'Runs' })).toHaveAttribute('tabindex', '0');
  } finally {
    if (originalScrollWidth) Object.defineProperty(HTMLElement.prototype, 'scrollWidth', originalScrollWidth);
    else delete (HTMLElement.prototype as { scrollWidth?: number }).scrollWidth;
    if (originalClientWidth) Object.defineProperty(HTMLElement.prototype, 'clientWidth', originalClientWidth);
    else delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
  }
});
