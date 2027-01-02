import type { Meta, StoryObj } from '@storybook/react-vite';
import { I18nProvider } from '../i18n';
import { CountRows } from './CountRows';

const meta = {
  title: 'Charts/CountRows',
  component: CountRows,
  parameters: { layout: 'padded' },
  args: {
    rows: [
      { label: 'Waiting', count: 2 },
      { label: 'Running', count: 8 },
      { label: 'Failed', count: 0 },
    ],
  },
} satisfies Meta<typeof CountRows>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Empty: Story = { args: { rows: [] } };
export const Zero: Story = { args: { rows: meta.args.rows.map(({ label }) => ({ label, count: 0 })) } };
export const LongLabels: Story = { args: { rows: [{ label: 'Averylongunbrokenlocalizedlabel'.repeat(5), count: 1234567 }] } };
export const Dense: Story = { args: { rows: Array.from({ length: 20 }, (_, i) => ({ label: `Team ${i + 1}`, count: i })) } };
export const Arabic: Story = {
  render: () => (
    <I18nProvider locale="ar">
      <CountRows
        rows={[
          { label: 'قيد الانتظار', count: 2 },
          { label: 'قيد التنفيذ', count: 8 },
        ]}
        format={new Intl.NumberFormat('ar-EG').format}
      />
    </I18nProvider>
  ),
};
