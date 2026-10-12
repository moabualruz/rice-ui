import type { Meta, StoryObj } from '@storybook/react-vite';

import { IntegrationTile } from './IntegrationTile';

const NOW = Date.UTC(2026, 9, 12, 14, 0, 0);
const MIN = 60_000;

const meta = {
  title: 'Status/IntegrationTile',
  component: IntegrationTile,
  args: {
    product: 'Gateway',
    version: '1.4.2',
    scope: 'read: work, evidence',
    permissionEpoch: 12,
    pendingDeliveries: 3,
    freshness: { now: NOW, budgetMs: 5 * MIN, observedAt: NOW - MIN },
  },
} satisfies Meta<typeof IntegrationTile>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const NothingPending: Story = { args: { pendingDeliveries: 0 } };
export const Stale: Story = { args: { freshness: { now: NOW, budgetMs: 5 * MIN, observedAt: NOW - 3 * 3_600_000 } } };
export const Unknown: Story = {
  args: { version: null, scope: null, permissionEpoch: null, pendingDeliveries: null, freshness: { now: NOW, budgetMs: 5 * MIN, observedAt: null } },
};
export const Denied: Story = { args: { state: 'denied', pendingDeliveries: null } };
export const Unavailable: Story = { args: { state: 'unavailable', pendingDeliveries: null } };
export const LongText: Story = {
  args: {
    product: 'Repository policy engine for protected branches across the whole organization',
    scope: 'read: work, evidence, policy, lineage, audit and every linked repository of the project',
  },
};
export const Dense: Story = {
  render: (args) => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: 8, width: '100%' }}>
      {Array.from({ length: 6 }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a static demo list
        <IntegrationTile key={i} {...args} product={`Product ${i + 1}`} pendingDeliveries={i % 2 ? null : i} />
      ))}
    </div>
  ),
  parameters: { layout: 'padded' },
};
