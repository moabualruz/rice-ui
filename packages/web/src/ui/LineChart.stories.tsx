import type { Meta, StoryObj } from '@storybook/react-vite';

import { LineChart } from './charts';

const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const series = [
  { name: 'Builds', values: [12, 18, 14, 22, 30, 12, 9], color: 'var(--cat-1)' },
  { name: 'Tests', values: [30, 28, 35, 40, 38, 20, 15], color: 'var(--cat-2)', dash: true },
];

const meta = {
  title: 'Charts/LineChart',
  component: LineChart,
  parameters: { layout: 'padded' },
  args: { labels, series, yTitle: 'Runs', xTitle: 'Day', label: 'Runs per day' },
} satisfies Meta<typeof LineChart>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const NoData: Story = { args: { labels: [], series: [{ name: 'Builds', values: [], color: 'var(--cat-1)' }] } };
export const LongLabels: Story = { args: { labels: labels.map((l) => `${l} of the release train`), yTitle: 'Runs completed per day across every repository', series } };
export const Dense: Story = {
  args: {
    labels: Array.from({ length: 120 }, (_, i) => `d${i}`),
    series: [{ name: 'Builds', values: Array.from({ length: 120 }, (_, i) => 20 + Math.round(Math.sin(i / 6) * 10)), color: 'var(--cat-1)', area: true }],
  },
};
