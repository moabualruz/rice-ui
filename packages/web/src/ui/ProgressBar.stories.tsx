import type { Meta, StoryObj } from '@storybook/react-vite';

import { ProgressBar } from './ProgressBar';

const meta = { title: 'Status/ProgressBar', component: ProgressBar, args: { label: 'Import', value: 40 }, parameters: { layout: 'padded' } } satisfies Meta<typeof ProgressBar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const ValueLabel: Story = { args: { label: 'Files uploaded', value: 3, maxValue: 8, valueLabel: '3 of 8 files' } };
export const Indeterminate: Story = { args: { label: 'Loading models', value: undefined } };
export const Ring: Story = { args: { label: 'Loading', variant: 'ring', value: undefined } };
export const RingWithLabel: Story = { args: { label: 'Refreshing keys', variant: 'ring', showLabel: true, size: 'small' } };
export const Empty: Story = { args: { label: 'Not started', value: 0 } };
export const Complete: Story = { args: { label: 'Done', value: 100 } };
export const LongText: Story = {
  args: { label: 'Synchronizing every channel, model and pricing rule from the upstream providers of the organization '.repeat(2), value: 62 },
};
export const Dense: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 8 }}>
      {Array.from({ length: 12 }, (_, i) => `p${i}`).map((id, i) => (
        <ProgressBar key={id} label={`Job ${i + 1}`} value={(i * 9) % 100} />
      ))}
    </div>
  ),
};
