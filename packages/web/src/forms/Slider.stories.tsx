import type { Meta, StoryObj } from '@storybook/react-vite';

import { Slider } from './Slider';

const meta = {
  title: 'Forms/Slider',
  component: Slider,
  args: { label: 'Retention (days)', defaultValue: 90, minValue: 1, maxValue: 365 },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof Slider>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const AtMinimum: Story = { args: { defaultValue: 1 } };
export const Disabled: Story = { args: { isDisabled: true } };
export const LongText: Story = {
  args: { label: 'How many days every report, audit trail and evidence bundle is retained before it is deleted', description: 'Longer retention uses more storage. '.repeat(3) },
};
export const Dense: Story = {
  render: (args) => (
    <div style={{ display: 'grid', gap: 8 }}>
      {Array.from({ length: 8 }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a static demo list
        <Slider key={i} {...args} label={`Setting ${i + 1}`} defaultValue={10 + i * 30} />
      ))}
    </div>
  ),
};
