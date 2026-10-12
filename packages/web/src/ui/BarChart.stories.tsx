import type { Meta, StoryObj } from '@storybook/react-vite';

import { BarChart } from './charts';

const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const series = [
  { name: 'Passed', values: [12, 18, 14, 22, 30], color: 'var(--cat-1)' },
  { name: 'Failed', values: [2, 1, 4, 3, 5], color: 'var(--cat-2)' },
];

const meta = {
  title: 'Charts/BarChart',
  component: BarChart,
  parameters: { layout: 'padded' },
  args: { labels, series, yTitle: 'Runs', xTitle: 'Day', label: 'Runs per day' },
} satisfies Meta<typeof BarChart>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Stacked: Story = { args: { mode: 'stack' } };
export const Diverging: Story = { args: { mode: 'diverge' } };
export const NoData: Story = { args: { labels: [], series: [{ name: 'Passed', values: [], color: 'var(--cat-1)' }] } };
export const LongLabels: Story = { args: { labels: labels.map((l) => `${l} of the release train`), yTitle: 'Runs completed per day across every repository' } };
export const Dense: Story = {
  args: {
    labels: Array.from({ length: 40 }, (_, i) => `d${i}`),
    series: [{ name: 'Passed', values: Array.from({ length: 40 }, (_, i) => 10 + (i % 9)), color: 'var(--cat-1)' }],
  },
};
