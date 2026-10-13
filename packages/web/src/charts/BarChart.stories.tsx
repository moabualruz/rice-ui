import type { Meta, StoryObj } from '@storybook/react-vite';

import { BarChart } from './BarChart';

const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const series = [
  { name: 'Passed', values: [12, 18, 14, 22, 30], color: 'var(--cat-1)' },
  { name: 'Failed', values: [2, 1, 4, 3, 5], color: 'var(--cat-2)' },
  { name: 'Skipped', values: [1, 0, 2, 1, 3], color: 'var(--cat-3)' },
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
export const Diverging: Story = { args: { mode: 'diverge', series: series.slice(0, 2) } };
export const UnknownReadings: Story = {
  args: {
    series: [
      { name: 'Passed', values: [12, null, 14, 22, null], color: 'var(--cat-1)' },
      { name: 'Failed', values: [2, 1, null, 3, 5], color: 'var(--cat-2)' },
    ],
    label: 'Runs with unreported days',
  },
};
export const WithBands: Story = {
  args: {
    series: [{ name: 'Queue wait', values: [20, 45, 80, 60, 95], color: 'var(--cat-1)' }],
    unit: ' s',
    bands: [{ id: 'slo', name: 'Over the target', from: 60, to: 120, tone: 'danger' }],
    label: 'Queue wait per day',
  },
};
export const NoData: Story = { args: { labels: [], series: [{ name: 'Passed', values: [], color: 'var(--cat-1)' }] } };
export const LongLabels: Story = { args: { labels: labels.map((l) => `${l} of the release train`), yTitle: 'Runs completed per day across every repository' } };
export const Dense: Story = {
  args: {
    labels: Array.from({ length: 40 }, (_, i) => `d${i}`),
    series: [{ name: 'Passed', values: Array.from({ length: 40 }, (_, i) => 10 + (i % 9)), color: 'var(--cat-1)' }],
  },
};
