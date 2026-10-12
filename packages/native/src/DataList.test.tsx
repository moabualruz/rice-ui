import { render, screen } from '@testing-library/react-native';

import { DataList, listColumnHelper } from './DataList';

type Run = { id: string; name: string; ms: number };
const rows: Run[] = [
  { id: 'a', name: 'build', ms: 420 },
  { id: 'b', name: 'lint', ms: 90 },
  { id: 'c', name: 'deploy', ms: 1300 },
];
const h = listColumnHelper<Run>();
const columns = h.columns([
  h.accessor('name', { header: 'Name', sortFn: 'text' }),
  h.accessor('ms', { header: 'Duration' }),
  h.display({ id: 'x', header: 'Open', enableSorting: false, cell: () => '' }),
]);

test('the table role is named, headers are columnheaders and rows render their cells', async () => {
  await render(<DataList accessibilityLabel="Runs" data={rows} columns={columns} getRowId={(r) => r.id} />);
  // A container is not an accessibility element, so the table role and name are asserted as props.
  expect(screen.getByLabelText('Runs').props.role).toBe('table');
  expect(screen.getAllByRole('columnheader')).toHaveLength(3);
  expect(screen.getByText('deploy')).toBeOnTheScreen();
});

test('a non-sortable header is disabled and an empty list shows the empty state', async () => {
  await render(<DataList accessibilityLabel="Runs" data={[]} columns={columns} getRowId={(r) => r.id} initialSorting={[{ id: 'ms', desc: true }]} />);
  expect(screen.getByRole('columnheader', { name: 'Open' })).toBeDisabled();
  expect(screen.getByText('No rows')).toBeOnTheScreen();
});

test('the empty state words come from the emptyLabel prop', async () => {
  await render(<DataList accessibilityLabel="Runs" data={[]} columns={columns} getRowId={(r) => r.id} emptyLabel="Keine Zeilen" />);
  expect(screen.getByText('Keine Zeilen')).toBeOnTheScreen();
  expect(screen.queryByText('No rows')).toBeNull();
});
