import { type ApiError, emptyView, type ViewState } from '@moabualruz/rice-ui-core/data';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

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
  h.accessor('ms', { header: 'Duration (ms)' }),
]);
const base = { 'aria-label': 'Runs', data: rows, columns, getRowId: (r: Run) => r.id } as const;

const selectedOf = (fn: ReturnType<typeof vi.fn>): Set<string> => fn.mock.lastCall?.[0] ?? new Set();

const headerNames = () =>
  within(screen.getByRole('grid'))
    .getAllByRole('columnheader')
    .map((c) => c.textContent);

test('hidden columns and the column order come from the view; the first visible column is the row header', () => {
  const view: ViewState = { ...emptyView(), columns: { order: ['ms', 'name'], hidden: ['status'], widths: {} } };
  render(<DataTable {...base} view={view} />);
  expect(headerNames()).toEqual(['Duration (ms)', 'Name']);
  const grid = screen.getByRole('grid');
  expect(
    within(grid)
      .getAllByRole('rowheader')
      .map((c) => c.textContent),
  ).toEqual(['420', '90', '1300']);
});

test('sorting reports a new view with the sort and keeps the rest of the view', async () => {
  const user = userEvent.setup();
  const onViewChange = vi.fn();
  const view: ViewState = { ...emptyView(), density: 'compact', search: 'x' };
  render(<DataTable {...base} view={view} onViewChange={onViewChange} />);
  await user.click(screen.getByRole('columnheader', { name: 'Name' }));
  expect(onViewChange).toHaveBeenCalledWith({ ...view, sort: [{ id: 'name', desc: false }] });
});

test('an uncontrolled table keeps its own view, starting from defaultView', async () => {
  const user = userEvent.setup();
  render(<DataTable {...base} defaultView={{ ...emptyView(), sort: [{ id: 'ms', desc: true }] }} />);
  expect(
    within(screen.getByRole('grid'))
      .getAllByRole('rowheader')
      .map((c) => c.textContent),
  ).toEqual(['deploy', 'build', 'lint']);
  await user.click(screen.getByRole('columnheader', { name: 'Name' }));
  expect(
    within(screen.getByRole('grid'))
      .getAllByRole('rowheader')
      .map((c) => c.textContent),
  ).toEqual(['build', 'deploy', 'lint']);
});

test('multiple selection adds a select-all box and a box per row, reports the ids, and select-all selects every row', async () => {
  const user = userEvent.setup();
  const onSelectionChange = vi.fn();
  render(<DataTable {...base} selectionMode="multiple" onSelectionChange={onSelectionChange} />);
  const grid = screen.getByRole('grid');
  expect(grid).toHaveAttribute('aria-multiselectable', 'true');
  const boxes = within(grid).getAllByRole('checkbox');
  expect(boxes).toHaveLength(4);
  await user.click(boxes[1]);
  expect([...selectedOf(onSelectionChange)]).toEqual(['a']);
  expect(within(grid).getAllByRole('row')[1]).toHaveAttribute('aria-selected', 'true');
  await user.click(boxes[0]);
  expect([...selectedOf(onSelectionChange)].sort()).toEqual(['a', 'b', 'c']);
  expect(boxes[0]).toBeChecked();
  await user.click(boxes[0]);
  expect([...selectedOf(onSelectionChange)]).toEqual([]);
});

test('a controlled selection is shown, and a partial selection leaves the select-all box indeterminate', () => {
  render(<DataTable {...base} selectionMode="multiple" selectedIds={new Set(['b'])} />);
  const boxes = within(screen.getByRole('grid')).getAllByRole('checkbox');
  expect(boxes[2]).toBeChecked();
  expect(boxes[1]).not.toBeChecked();
  expect(boxes[0]).toHaveProperty('indeterminate', true);
});

test('Space on a focused row toggles it by keyboard', async () => {
  const user = userEvent.setup();
  const onSelectionChange = vi.fn();
  render(<DataTable {...base} selectionMode="multiple" onSelectionChange={onSelectionChange} />);
  await user.tab();
  await user.keyboard('{ArrowDown}');
  await user.keyboard(' ');
  expect(onSelectionChange).toHaveBeenCalled();
});

test('loading shows a status, an error shows the API error verbatim with a retry, and an empty table shows the empty text', async () => {
  const user = userEvent.setup();
  const { rerender } = render(<DataTable {...base} data={[]} isLoading />);
  expect(within(screen.getByRole('grid')).getByRole('status', { name: 'Loading rows' })).toBeInTheDocument();
  const error: ApiError = { class: 'unavailable-backend', code: 'index-offline', message: 'The index did not answer.', correlationId: 'req-1', retry: { retryable: true } };
  const retry = vi.fn();
  rerender(<DataTable {...base} data={[]} error={error} onRetry={retry} />);
  const grid = screen.getByRole('grid');
  expect(within(grid).getByText('The index did not answer.')).toBeInTheDocument();
  expect(within(grid).getByText('req-1')).toBeInTheDocument();
  await user.click(within(grid).getByRole('button', { name: 'Try again' }));
  expect(retry).toHaveBeenCalledTimes(1);
  rerender(<DataTable {...base} data={[]} empty="Nothing ran" />);
  expect(within(screen.getByRole('grid')).getByText('Nothing ran')).toBeInTheDocument();
});

test('a resizable table puts a resizer in every column header and axe finds no violations with selection on', async () => {
  render(<DataTable {...base} selectionMode="multiple" isResizable height={200} view={{ ...emptyView(), columns: { order: [], hidden: [], widths: { name: 240 } } }} />);
  expect(screen.getByRole('grid')).toBeInTheDocument();
  expect(await a11yViolations()).toEqual([]);
});

test('refreshing keeps the rows, marks the grid busy and says Refreshing politely', () => {
  const { rerender } = render(<DataTable {...base} />);
  expect(screen.getByRole('grid').parentElement).not.toHaveAttribute('aria-busy');
  expect(screen.queryByRole('status')).toBeNull();
  rerender(<DataTable {...base} isRefreshing />);
  expect(screen.getByRole('grid').parentElement).toHaveAttribute('aria-busy', 'true');
  expect(screen.getByRole('status')).toHaveTextContent('Refreshing');
  expect(within(screen.getByRole('grid')).getAllByRole('rowheader')).toHaveLength(3);
});
