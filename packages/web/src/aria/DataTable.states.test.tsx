import { emptyView } from '@moabualruz/rice-ui-core/data';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, test, vi } from 'vitest';

import { I18nProvider } from '../i18n/I18nProvider';
import { a11yViolations } from '../test/axe';
import { columnHelper, DataTable } from './DataTable';

// The rest of the AirFVR collection states: restricted, partial coverage, the freshness line, row actions with denial
// reasons, pages, column toggles, and reveal across pages and in a resizable windowed table.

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
  h.accessor('ms', { header: 'Duration (ms)', enableHiding: false }),
]);
const base = { 'aria-label': 'Runs', data: rows, columns, getRowId: (r: Run) => r.id } as const;
const rowHeaders = () =>
  within(screen.getByRole('grid'))
    .queryAllByRole('rowheader')
    .map((c) => c.textContent);

HTMLElement.prototype.scrollIntoView ??= () => {};

test('restricted shows the reason in place of the rows, as a status', async () => {
  const { container, rerender } = render(<DataTable {...base} restricted />);
  expect(screen.queryByRole('grid')).toBeNull();
  expect(screen.getByRole('status')).toHaveTextContent('You do not have access to these rows');
  expect(await a11yViolations(container)).toEqual([]);
  rerender(<DataTable {...base} restricted="Ask a release manager for access" />);
  expect(screen.getByTestId('data-table-restricted')).toHaveTextContent('Ask a release manager for access');
});

test('partial coverage puts a banner above the rows, and full coverage none', () => {
  const { rerender } = render(<DataTable {...base} coverage={{ answered: 2, total: 3, missing: ['eu-west'] }} />);
  expect(screen.getByText(/Not answered: eu-west/)).toBeInTheDocument();
  expect(rowHeaders()).toHaveLength(5);
  rerender(<DataTable {...base} coverage={{ answered: 3, total: 3 }} />);
  expect(screen.queryByText(/Not answered/)).toBeNull();
});

test('the freshness line words the age of the rows against the budget', () => {
  render(<DataTable {...base} freshness={{ observedAt: 0, now: 10 * 60_000, budgetMs: 5 * 60_000 }} />);
  expect(screen.getByText('Stale')).toBeInTheDocument();
  expect(screen.getAllByText(/10 minutes ago/).length).toBeGreaterThan(0);
});

test('row actions run, and a denied action is disabled with its reason tied to it', async () => {
  const user = userEvent.setup();
  const retry = vi.fn();
  const { container } = render(
    <DataTable
      {...base}
      data={rows.slice(0, 2)}
      rowActions={(row) => [
        { id: 'retry', label: 'Retry', onPress: () => retry(row.id) },
        { id: 'delete', label: 'Delete', onPress: () => {}, deniedReason: row.id === 'a' ? 'Only owners delete runs' : undefined },
      ]}
    />,
  );
  expect(screen.getByRole('columnheader', { name: 'Actions' })).toBeInTheDocument();
  expect(screen.getByRole('region', { name: 'Runs' })).toBeInTheDocument();
  const [first] = within(screen.getByRole('grid')).getAllByRole('row').slice(1);
  await user.click(within(first as HTMLElement).getByRole('button', { name: 'Retry' }));
  expect(retry).toHaveBeenCalledWith('a');
  const denied = within(first as HTMLElement).getByRole('button', { name: 'Delete' });
  expect(denied).toBeDisabled();
  expect(denied).toHaveAccessibleDescription('Only owners delete runs');
  const [, second] = within(screen.getByRole('grid')).getAllByRole('row').slice(1);
  expect(within(second as HTMLElement).getByRole('button', { name: 'Delete' })).toBeEnabled();
  expect(await a11yViolations(container)).toEqual([]);
});

test('a refresh that removes the last local page shows the remaining matches and corrects the page', () => {
  const onPageChange = vi.fn();
  const props = { ...base, view: { ...emptyView(), search: 'd' }, page: { index: 1, size: 2 }, onPageChange };
  const { rerender } = render(<DataTable {...props} />);
  expect(screen.getByText('docs')).toBeInTheDocument();
  expect(onPageChange).not.toHaveBeenCalled();
  rerender(<DataTable {...props} data={rows.slice(0, -1)} />);
  expect(onPageChange).toHaveBeenCalledWith(0);
  expect(rowHeaders()).toEqual(['build', 'deploy']);
  expect(screen.getByText('1 to 2 of 2')).toBeInTheDocument();
  expect(screen.queryByText('No rows match the search')).toBeNull();
});

test.each([
  { isLoading: true },
  { error: { class: 'unavailable-backend' as const, code: 'offline', message: 'No answer', correlationId: 'r1', retry: { retryable: true } } },
  { restricted: true },
  { hasMore: true, autoLoadMore: false, onLoadMore: vi.fn() },
])('rows that are still to come do not change the page: %o', (state) => {
  const onPageChange = vi.fn();
  const props = { ...base, page: { index: 1, size: 2 }, onPageChange };
  const { rerender } = render(<DataTable {...props} data={[]} {...state} />);
  rerender(<DataTable {...props} />);
  expect(onPageChange).not.toHaveBeenCalled();
});

function Paged(props: { search?: string; revealId?: string }) {
  const [index, setIndex] = useState(1);
  return (
    <>
      <output data-testid="page">{index}</output>
      <DataTable
        {...base}
        view={{ ...emptyView(), search: props.search ?? '' }}
        page={{ index, size: 2 }}
        onPageChange={setIndex}
        {...(props.revealId ? { reveal: { id: props.revealId, seq: 1 } } : {})}
      />
    </>
  );
}

test('a page shows its slice with a Pagination below, and the buttons move between pages', async () => {
  const user = userEvent.setup();
  render(<Paged />);
  expect(rowHeaders()).toEqual(['deploy', 'test']);
  expect(screen.getByRole('navigation', { name: 'Pagination' })).toHaveTextContent('3 to 4 of 5');
  await user.click(screen.getByRole('button', { name: 'Next page' }));
  expect(rowHeaders()).toEqual(['docs']);
  expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
  await user.click(screen.getByRole('button', { name: 'Previous page' }));
  await user.click(screen.getByRole('button', { name: 'Previous page' }));
  expect(rowHeaders()).toEqual(['build', 'lint']);
});

test('a new search asks for the first page', () => {
  const { rerender } = render(<Paged />);
  expect(screen.getByTestId('page')).toHaveTextContent('1');
  rerender(<Paged search="d" />);
  expect(screen.getByTestId('page')).toHaveTextContent('0');
  expect(rowHeaders()).toEqual(['build', 'deploy']);
});

test('reveal of a row on another page asks for that page and then scrolls to it', async () => {
  const scrolled: string[] = [];
  const spy = vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(function (this: HTMLElement) {
    scrolled.push(this.dataset.rowId ?? '');
  });
  render(<Paged revealId="e" />);
  expect(screen.getByTestId('page')).toHaveTextContent('2');
  await waitFor(() => expect(scrolled).toContain('e'));
  spy.mockRestore();
});

test('remote pages show data as the page and count with totalRows, or say the total is unknown', () => {
  const { rerender } = render(<DataTable {...base} data={rows.slice(0, 2)} processing="remote" page={{ index: 0, size: 2 }} onPageChange={() => {}} totalRows={40} />);
  expect(rowHeaders()).toEqual(['build', 'lint']);
  expect(screen.getByRole('navigation', { name: 'Pagination' })).toHaveTextContent('1 to 2 of 40');
  rerender(<DataTable {...base} data={rows.slice(0, 2)} processing="remote" page={{ index: 0, size: 2 }} onPageChange={() => {}} />);
  expect(screen.getByRole('navigation', { name: 'Pagination' })).toHaveTextContent('1 to 2, total: unknown');
});

test('column toggles hide and show a column in the view; the first column and opted-out ones have none', async () => {
  const user = userEvent.setup();
  const onViewChange = vi.fn();
  function Toggled() {
    const [view, setView] = useState(emptyView());
    return (
      <DataTable
        {...base}
        columnToggles
        view={view}
        onViewChange={(v) => {
          setView(v);
          onViewChange(v);
        }}
      />
    );
  }
  const { container } = render(<Toggled />);
  const group = screen.getByRole('group', { name: 'Columns' });
  expect(
    within(group)
      .getAllByRole('checkbox')
      .map((b) => b.closest('label')?.textContent),
  ).toEqual(['Status']);
  await user.click(within(group).getByRole('checkbox', { name: 'Status' }));
  expect(onViewChange).toHaveBeenLastCalledWith(expect.objectContaining({ columns: expect.objectContaining({ hidden: ['status'] }) }));
  expect(screen.queryByRole('columnheader', { name: 'Status' })).toBeNull();
  await user.click(within(group).getByRole('checkbox', { name: 'Status' }));
  expect(screen.getByRole('columnheader', { name: 'Status' })).toBeInTheDocument();
  expect(await a11yViolations(container)).toEqual([]);
});

test('reveal in a resizable windowed table moves the resizable container, which is the scroller there', () => {
  const many = Array.from({ length: 300 }, (_, i) => ({ id: `r${i}`, name: `job-${i}`, status: 'info', ms: i }));
  render(<DataTable {...base} data={many} height={200} virtualized isResizable reveal={{ id: 'r200', seq: 1 }} />);
  expect((screen.getByRole('grid').parentElement as HTMLElement).scrollTop).toBe(199 * 40);
});

test('the new words come from the Arabic catalog', () => {
  render(
    <I18nProvider locale="ar" messages={{ 'dataTable.restricted': 'لا يمكنك الوصول إلى هذه الصفوف', 'dataTable.actions': 'الإجراءات' }}>
      <DataTable {...base} restricted />
      <DataTable {...base} aria-label="With actions" rowActions={() => [{ id: 'x', label: 'X', onPress: () => {} }]} />
    </I18nProvider>,
  );
  expect(screen.getByText('لا يمكنك الوصول إلى هذه الصفوف')).toBeInTheDocument();
  expect(screen.getByRole('columnheader', { name: 'الإجراءات' })).toBeInTheDocument();
});

test('each denied action describes its own row across punctuation and repeated tables', () => {
  const data = [
    { ...rows[0], id: 'a/b' },
    { ...rows[1], id: 'a:b' },
  ];
  for (const label of ['First', 'Second']) {
    render(<DataTable {...base} data={data} rowActions={(row) => [{ id: 'delete', label: 'Delete', onPress: () => {}, deniedReason: `${label} ${row.id}` }]} />);
  }
  const buttons = screen.getAllByRole('button', { name: 'Delete' });
  expect(buttons).toHaveLength(4);
  buttons.forEach((button, index) => {
    expect(button).toHaveAccessibleDescription(`${index < 2 ? 'First' : 'Second'} ${data[index % 2].id}`);
  });
});

test('an empty search keeps manual paging and retry reachable without announcing completion', async () => {
  const user = userEvent.setup();
  const onLoadMore = vi.fn();
  const props = { ...base, view: { ...emptyView(), search: 'zzz' }, onLoadMore, autoLoadMore: false };
  const { rerender } = render(<DataTable {...props} loadMoreError="Page failed" />);
  expect(screen.getByRole('alert')).toHaveTextContent('Page failed');
  expect(screen.queryByText('All results loaded')).toBeNull();
  await user.click(screen.getByRole('button', { name: 'Try again' }));
  rerender(<DataTable {...props} hasMore />);
  await user.click(screen.getByRole('button', { name: 'Load more' }));
  expect(onLoadMore).toHaveBeenCalledTimes(2);
  rerender(<DataTable {...props} />);
  expect(screen.queryByText('All results loaded')).toBeNull();
});

test('windowed action rows grow for explanations and wrapped actions while single actions stay fixed', () => {
  const data = Array.from({ length: 10_000 }, (_, i) => ({ ...rows[0], id: String(i) }));
  const remove = { id: 'remove', label: 'Remove', onPress: () => {} };
  const measured = new Set<string>();
  const viewport = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(240);
  const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
  // jsdom has no layout. Supply the intrinsic heights of the two multiline action cells.
  const height = vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function (this: Element) {
    const row = this.closest('[data-row-id]')?.getAttribute('data-row-id');
    if (row && this.firstElementChild?.getAttribute('role') === 'gridcell') {
      measured.add(row);
      if (this.textContent?.includes('Remove')) return row === '0' ? 82 : 68;
    }
    return 30;
  });
  try {
    const { container } = render(
      <DataTable
        {...base}
        data={data}
        columns={columns.slice(0, 1)}
        virtualized
        height={240}
        view={{ ...emptyView(), density: 'compact' }}
        rowActions={({ id }) =>
          id === '0' ? [{ ...remove, deniedReason: 'Only failed runs can be removed' }] : id === '1' ? [remove, { ...remove, id: 'copy', label: 'Copy' }] : [remove]
        }
      />,
    );
    const allocation = (id: number) => container.querySelector(`[data-row-id="${id}"]`)?.parentElement?.style.height;
    expect(allocation(2)).toBe('30px');
    expect(allocation(0)).toBe('82px');
    expect(allocation(1)).toBe('68px');
    expect(measured.has('2')).toBe(false);
    expect(container.querySelectorAll('[data-row-id]').length).toBeLessThan(100);
  } finally {
    height.mockRestore();
    viewport.mockRestore();
    width.mockRestore();
  }
});

test('the final page moves focus to the first new row by identity after sorting', async () => {
  const user = userEvent.setup();
  const props = { ...base, onLoadMore: vi.fn(), autoLoadMore: false, initialSorting: [{ id: 'name', desc: false }] };
  const { rerender } = render(<DataTable {...props} data={rows.slice(0, 2)} hasMore />);
  screen.getByRole('button', { name: 'Load more' }).focus();
  await user.keyboard('{Enter}');
  expect(props.onLoadMore).toHaveBeenCalledOnce();
  rerender(<DataTable {...props} />);
  await waitFor(() => expect(screen.getByRole('rowheader', { name: 'deploy' }).closest('[role="row"],tr')).toHaveFocus());
});

test('the final page brings the first new windowed row into view before focusing it', async () => {
  const user = userEvent.setup();
  const viewport = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(240);
  const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800);
  try {
    const data = Array.from({ length: 150 }, (_, i) => ({ ...rows[0], id: String(i) }));
    const props = { ...base, virtualized: true, height: 240, autoLoadMore: false, onLoadMore: vi.fn() };
    const { rerender } = render(<DataTable {...props} data={data.slice(0, 100)} hasMore />);
    screen.getByRole('button', { name: 'Load more' }).focus();
    await user.keyboard('{Enter}');
    rerender(<DataTable {...props} data={data} />);
    await waitFor(() => expect(document.activeElement).toHaveAttribute('data-row-id', '100'));
  } finally {
    viewport.mockRestore();
    width.mockRestore();
  }
});

test('the final page with no matches focuses the search status when the footer disappears', async () => {
  const user = userEvent.setup();
  const props = { ...base, view: { ...emptyView(), search: 'zzz' }, autoLoadMore: false, onLoadMore: vi.fn() };
  const { rerender } = render(<DataTable {...props} hasMore />);
  await user.click(screen.getByRole('button', { name: 'Load more' }));
  rerender(<DataTable {...props} />);
  expect(screen.getByTestId('data-table-matching')).toHaveFocus();
});
