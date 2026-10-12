import type { Meta, StoryObj } from '@storybook/react-vite';

import { MetricTile } from './MetricTile';

const NOW = Date.UTC(2026, 9, 12, 14, 0, 0);
const MIN = 60_000;
const fresh = { now: NOW, budgetMs: 5 * MIN, observedAt: NOW - MIN };

const meta = { title: 'Status/MetricTile', component: MetricTile, args: { label: 'Runners online', value: 7, denominator: 10, freshness: fresh } } satisfies Meta<
  typeof MetricTile
>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const ObservedZero: Story = { args: { label: 'Failed jobs', value: 0, denominator: 40 } };
export const WithUnknown: Story = { args: { unknown: 2 } };
export const Stale: Story = { args: { freshness: { ...fresh, observedAt: NOW - 3 * 3_600_000 } } };
export const Unknown: Story = { args: { value: null, freshness: { ...fresh, observedAt: null } } };
export const Unavailable: Story = { args: { state: 'unavailable', value: 0 } };
export const Denied: Story = { args: { state: 'denied', value: 5 } };
export const NoItems: Story = { args: { value: 0, denominator: 0 } };
export const AllUnknown: Story = { args: { value: 0, denominator: 4, unknown: 4 } };
export const NoDenominator: Story = { args: { label: 'Queue depth', value: 12, denominator: undefined, unit: ' jobs' } };
export const LongLabel: Story = { args: { label: 'Runners online across every pool and every registered repository in the organization' } };
export const Dense: Story = {
  render: (args) => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 8, width: '100%' }}>
      {Array.from({ length: 8 }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a static demo list
        <MetricTile key={i} {...args} label={`Pool ${i + 1}`} value={i} denominator={10} unknown={i % 3} />
      ))}
    </div>
  ),
  parameters: { layout: 'padded' },
};
