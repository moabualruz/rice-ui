import { emptyView, type ViewState } from '@moabualruz/rice-ui-core/data';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { I18nProvider } from '../i18n/I18nProvider';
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
  h.accessor('name', { header: 'Name', sortFn: 'text', enableGlobalFilter: true }),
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

const many = Array.from({ length: 10_000 }, (_, i) => ({
  id: `r${i}`,
  name: `job-${i + 1}`,
  status: ['success', 'danger', 'info', 'warn'][i % 4] as string,
  ms: 100 + ((i * 37) % 900),
}));

function Controlled(props: Partial<React.ComponentProps<typeof DataTable<Run>>>) {
  const [view, setView] = useState<ViewState>(emptyView());
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      <DataTable
        aria-label="Pipeline runs"
        data={rows}
        columns={columns}
        getRowId={(r: Run) => r.id}
        view={view}
        onViewChange={setView}
        selectedIds={selected}
        onSelectionChange={setSelected}
        {...props}
      />
      <output aria-label="State">{`selected ${selected.size}, density ${view.density}, hidden ${view.columns.hidden.join(',') || 'none'}, widths ${JSON.stringify(view.columns.widths)}`}</output>
    </div>
  );
}

export const Selectable: Story = { render: () => <Controlled selectionMode="multiple" /> };
export const Resizable: Story = { render: () => <Controlled isResizable height={260} /> };
export const ColumnsHidden: Story = { render: () => <Controlled view={{ ...emptyView(), columns: { order: ['ms', 'name'], hidden: ['status'], widths: {} } }} /> };
export const Compact: Story = { render: () => <Controlled selectionMode="multiple" view={{ ...emptyView(), density: 'compact' }} /> };
export const StickyHeader: Story = { args: { data: many.slice(0, 80), height: 260 } };
export const Virtualized: Story = {
  args: { 'aria-label': 'Ten thousand runs', data: many, height: 360, virtualized: true, selectionMode: 'multiple' },
};
export const Loading: Story = { args: { data: [], isLoading: true } };
export const ErrorState: Story = {
  args: {
    data: [],
    error: { class: 'unavailable-backend', code: 'index-offline', message: 'The index did not answer.', correlationId: 'req-7f3a', retry: { retryable: true, afterSeconds: 30 } },
    onRetry: () => {},
  },
};
export const Refreshing: Story = { args: { isRefreshing: true } };
export const SingleSelection: Story = { render: () => <Controlled selectionMode="single" /> };
export const Searched: Story = { args: { view: { ...emptyView(), search: 'de' } } };
export const SearchedNoMatch: Story = { args: { view: { ...emptyView(), search: 'zzz' } } };
export const RowAction: Story = { args: { onRowAction: () => {} } };
export const Cards: Story = { render: () => <Controlled layout="cards" selectionMode="multiple" /> };
export const Auto: Story = { args: { layout: 'auto' } };
export const ArabicRtl: Story = {
  args: { 'aria-label': 'تشغيلات خط الإنتاج', view: { ...emptyView(), search: 'd' } },
  decorators: [
    (Story) => (
      <I18nProvider locale="ar" messages={{ 'dataTable.matching': '{matching} من {total} صفوف مطابقة', 'dataTable.empty': 'لا توجد صفوف' }}>
        <Story />
      </I18nProvider>
    ),
  ],
};
export const Restricted: Story = { args: { restricted: true } };
export const PartialCoverage: Story = { args: { coverage: { answered: 2, total: 3, missing: ['eu-west'], reason: 'The region did not answer in time' } } };
// A fixed clock keeps the story stable in the catalog: observed ten minutes before now against a five minute budget.
export const Freshness: Story = { args: { freshness: { observedAt: Date.UTC(2026, 10, 1, 12, 0), now: Date.UTC(2026, 10, 1, 12, 10), budgetMs: 5 * 60_000 } } };
export const RowActions: Story = {
  args: {
    rowActions: (row: Run) => [
      { id: 'retry', label: 'Retry', onPress: () => {} },
      { id: 'delete', label: 'Delete', onPress: () => {}, deniedReason: row.status === 'danger' ? undefined : 'Only failed runs can be deleted' },
    ],
  },
};
function PagedTable() {
  const [index, setIndex] = useState(0);
  return <DataTable aria-label="Pipeline runs" data={rows} columns={columns} getRowId={(r: Run) => r.id} page={{ index, size: 2 }} onPageChange={setIndex} />;
}
export const Paged: Story = { render: () => <PagedTable /> };
export const ColumnToggles: Story = { render: () => <Controlled columnToggles /> };
