import type { LineChartSeriesProps } from '@moabualruz/rice-ui-core/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import type { ComponentType } from 'react';

import { LineChart } from './LineChart';

const labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const series = [
  { name: 'Builds', values: [12, 18, 14, 22, 30, 12, 9], color: 'var(--cat-1)' },
  { name: 'Tests', values: [30, 28, 35, 40, 38, 20, 15], color: 'var(--cat-2)', dash: true },
];

// The stories show the shared series input; the deprecated values input is covered by charts.test.tsx.
const component: ComponentType<LineChartSeriesProps> = LineChart;

const meta = {
  title: 'Charts/LineChart',
  component,
  parameters: { layout: 'padded' },
  args: { labels, series, yTitle: 'Runs', xTitle: 'Day', label: 'Runs per day' },
} satisfies Meta<LineChartSeriesProps>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithBands: Story = {
  args: {
    series: [{ name: 'Disk used', values: [52, 58, 66, 72, 81, 88, 91], color: 'var(--cat-1)', area: true }],
    unit: '%',
    yTitle: 'Percent',
    label: 'Disk use over a week',
    bands: [
      { id: 'ok', name: 'Healthy', from: 0, to: 70, tone: 'success' },
      { id: 'watch', name: 'Watch', from: 70, to: 85, tone: 'warn' },
      { id: 'limit', name: 'At limit', from: 85, to: 100, tone: 'danger' },
    ],
  },
};
export const UnknownReadings: Story = {
  args: {
    series: [
      { name: 'Latency p50', values: [12, 14, null, null, 18, 20, 19], color: 'var(--cat-1)' },
      { name: 'Latency p99', values: [40, null, 55, 60, null, 70, 66], color: 'var(--cat-2)' },
    ],
    label: 'Latency with unreadings',
  },
};
export const NoData: Story = { args: { labels: [], series: [{ name: 'Builds', values: [], color: 'var(--cat-1)' }] } };
export const LongLabels: Story = { args: { labels: labels.map((l) => `${l} of the release train`), yTitle: 'Runs completed per day across every repository', series } };
export const Dense: Story = {
  args: {
    labels: Array.from({ length: 120 }, (_, i) => `d${i}`),
    series: [{ name: 'Builds', values: Array.from({ length: 120 }, (_, i) => 20 + Math.round(Math.sin(i / 6) * 10)), color: 'var(--cat-1)', area: true }],
  },
};
export const TenThousandPoints: Story = {
  args: {
    labels: Array.from({ length: 10_000 }, (_, i) => `t${i}`),
    series: [{ name: 'Signal', values: Array.from({ length: 10_000 }, (_, i) => 50 + Math.round(Math.sin(i / 40) * 30 + (i === 4000 ? 90 : 0))), color: 'var(--cat-1)' }],
    maxPoints: 400,
    label: 'A long series, thinned for drawing',
  },
};
