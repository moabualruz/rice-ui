import type { Meta, StoryObj } from '@storybook/react-vite';

import { Separator } from './Separator';

const meta = {
  title: 'Layout/Separator',
  component: Separator,
  parameters: { layout: 'padded' },
  render: (args) => (
    <div style={{ display: 'flex', flexDirection: args.orientation === 'vertical' ? 'row' : 'column', gap: 8 }}>
      <span>Before</span>
      <Separator {...args} />
      <span>After</span>
    </div>
  ),
} satisfies Meta<typeof Separator>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Vertical: Story = { args: { orientation: 'vertical' } };
export const Decorative: Story = { args: { decorative: true } };
export const Dense: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 4 }}>
      {Array.from({ length: 10 }, (_, i) => `s${i}`).map((id, i) => (
        <div key={id} style={{ display: 'grid', gap: 4 }}>
          <span>{`Row ${i + 1}`}</span>
          <Separator />
        </div>
      ))}
    </div>
  ),
};
