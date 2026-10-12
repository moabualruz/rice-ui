import type { Meta, StoryObj } from '@storybook/react-vite';

import { columnHelper, DataTable } from './DataTable';

type Run = { id: string; name: string; status: string; ms: number };
const rows: Run[] = [
  { id: 'a', name: 'build', status: 'success', ms: 420 },
  { id: 'b', name: 'lint', status: 'danger', ms: 90 },
  { id: 'c', name: 'deploy', status: 'info', ms: 1300 },
  { id: 'd', name: 'test', status: 'warn', ms: 2210 },
];
const h = columnHelper<Run>();
const columns = h.columns([
  h.accessor('name', { header: 'Name', sortFn: 'text' }),
  h.accessor('status', { header: 'Status', sortFn: 'text' }),
  h.accessor('ms', { header: 'Duration (ms)' }),
]);

const meta = {
  title: 'Aria/DataTable',
  component: DataTable<Run>,
  args: { 'aria-label': 'Pipeline runs', data: rows, columns, getRowId: (r: Run) => r.id },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof DataTable<Run>>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const SortedByDuration: Story = { args: { initialSorting: [{ id: 'ms', desc: true }] } };
export const Empty: Story = { args: { data: [], empty: 'No runs yet' } };
export const LongText: Story = {
  args: {
    data: rows.map((r) => ({ ...r, name: `${r.name} of the release candidate for every connected repository and every linked branch in the workspace` })),
  },
};
export const Dense: Story = {
  args: {
    data: Array.from({ length: 60 }, (_, i) => ({ id: `r${i}`, name: `job-${i}`, status: ['success', 'danger', 'info', 'warn'][i % 4], ms: 100 + ((i * 37) % 900) })),
  },
};
