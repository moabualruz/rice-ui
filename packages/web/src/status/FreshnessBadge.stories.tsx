import type { Meta, StoryObj } from '@storybook/react-vite';

import { FreshnessBadge } from './FreshnessBadge';

const NOW = Date.UTC(2026, 9, 12, 14, 0, 0);
const MIN = 60_000;

const meta = {
  title: 'Status/FreshnessBadge',
  component: FreshnessBadge,
  args: { now: NOW, budgetMs: 5 * MIN, observedAt: NOW - 2 * MIN },
} satisfies Meta<typeof FreshnessBadge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Stale: Story = { args: { observedAt: NOW - 3 * 3_600_000 } };
export const Unknown: Story = { args: { observedAt: null } };
export const Partial: Story = { args: { state: 'partial' } };
export const Denied: Story = { args: { state: 'denied' } };
export const Unavailable: Story = { args: { state: 'unavailable' } };
export const LongWords: Story = {
  args: {
    observedAt: NOW - 2 * MIN,
    labels: { fresh: 'Current as of the most recent successful observation', ago: (d: string) => `${d} ago according to the source clock` },
  },
};
export const Dense: Story = {
  render: (args) => (
    <div style={{ display: 'grid', gap: 4 }}>
      {Array.from({ length: 12 }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a static demo list
        <FreshnessBadge key={i} {...args} observedAt={NOW - i * 3 * MIN} state={i % 5 === 4 ? 'partial' : 'ok'} />
      ))}
    </div>
  ),
};
