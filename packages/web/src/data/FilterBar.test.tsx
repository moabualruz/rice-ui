import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { FilterBar } from './FilterBar';

const columns = [
  { id: 'name', label: 'Name' },
  { id: 'status', label: 'Status' },
];

test('it is a search landmark with a search field that reports typing and a Clear action that shows only with filters', async () => {
  const user = userEvent.setup();
  const onSearchChange = vi.fn();
  const onClear = vi.fn();
  const { rerender } = render(<FilterBar aria-label="Filter runs" search="" onSearchChange={onSearchChange} onClear={onClear} />);
  // jsdom does not map the <search> element to a role; the Playwright run checks the landmark in Chromium.
  expect(screen.getByLabelText('Filter runs').tagName).toBe('SEARCH');
  await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'b');
  expect(onSearchChange).toHaveBeenCalledWith('b');
  expect(screen.queryByRole('button', { name: 'Clear filters' })).toBeNull();
  rerender(<FilterBar aria-label="Filter runs" search="b" onSearchChange={onSearchChange} hasFilters onClear={onClear} />);
  await user.click(screen.getByRole('button', { name: 'Clear filters' }));
  expect(onClear).toHaveBeenCalledTimes(1);
});

test('the Columns panel lists the columns, unchecking one hides it, and the last visible column cannot be unchecked', async () => {
  const user = userEvent.setup();
  const onHidden = vi.fn();
  const { rerender } = render(<FilterBar aria-label="Filter runs" search="" onSearchChange={() => {}} columns={columns} hiddenColumns={[]} onHiddenColumnsChange={onHidden} />);
  await user.click(screen.getByRole('button', { name: 'Columns' }));
  const panel = await screen.findByRole('dialog', { name: 'Visible columns' });
  await user.click(within(panel).getByRole('checkbox', { name: 'Status' }));
  expect(onHidden).toHaveBeenLastCalledWith(['status']);
  rerender(<FilterBar aria-label="Filter runs" search="" onSearchChange={() => {}} columns={columns} hiddenColumns={['status']} onHiddenColumnsChange={onHidden} />);
  onHidden.mockClear();
  await user.click(within(screen.getByRole('dialog', { name: 'Visible columns' })).getByRole('checkbox', { name: 'Name' }));
  expect(onHidden).not.toHaveBeenCalled();
});

test('density is a pressed group, product filters are rendered, and axe finds no violations', async () => {
  const user = userEvent.setup();
  const onDensity = vi.fn();
  render(
    <FilterBar aria-label="Filter runs" search="" onSearchChange={() => {}} density="comfortable" onDensityChange={onDensity}>
      <button type="button">Status filter</button>
    </FilterBar>,
  );
  expect(screen.getByRole('button', { name: 'Comfortable' })).toHaveAttribute('aria-pressed', 'true');
  await user.click(screen.getByRole('button', { name: 'Compact' }));
  expect(onDensity).toHaveBeenCalledWith('compact');
  expect(screen.getByRole('button', { name: 'Status filter' })).toBeInTheDocument();
  expect(await a11yViolations()).toEqual([]);
});
