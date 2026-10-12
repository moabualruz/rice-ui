import type { Meta, StoryObj } from '@storybook/react-vite';

import { Gauge } from './charts';

const meta = { title: 'Charts/Gauge', component: Gauge, args: { value: 42, label: 'Disk' } } satisfies Meta<typeof Gauge>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Unreported: Story = { args: { value: null } };
export const AtLimit: Story = { args: { value: 93 } };
export const LongLabel: Story = { args: { label: 'Write-ahead log volume on the primary node' } };
export const Sizes: Story = {
  render: () => (
    <div style={{ display: 'flex', gap: 12, alignItems: 'end', flexWrap: 'wrap' }}>
      {[48, 64, 84, 120].map((size) => (
        <Gauge key={size} value={64} label="Load" size={size} />
      ))}
    </div>
  ),
};
