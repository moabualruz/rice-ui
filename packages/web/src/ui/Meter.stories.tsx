import type { Meta, StoryObj } from '@storybook/react-vite';

import { Meter } from './charts';

const meta = { title: 'Charts/Meter', component: Meter, args: { value: 42, label: 'Disk 42 percent' } } satisfies Meta<typeof Meter>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Empty: Story = { args: { value: 0, label: 'Disk 0 percent' } };
export const AtLimit: Story = { args: { value: 96, label: 'Disk 96 percent, at limit' } };
export const LongLabel: Story = { args: { label: 'Write-ahead log volume on the primary node, 42 percent of the configured budget' } };
export const Dense: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 4, width: 240 }}>
      {Array.from({ length: 12 }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a static demo list
        <Meter key={i} value={i * 9} label={`Lane ${i + 1} ${i * 9} percent`} />
      ))}
    </div>
  ),
};
