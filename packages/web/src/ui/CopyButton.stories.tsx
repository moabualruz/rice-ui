import type { Meta, StoryObj } from '@storybook/react-vite';

import { CopyButton } from './CopyButton';

const resolves = { writeText: () => Promise.resolve() };
const rejects = { writeText: () => Promise.reject(new Error('denied')) };

const meta = {
  title: 'Kit/CopyButton',
  component: CopyButton,
  args: { value: 'sk-live-0123456789', label: 'Copy key', clipboard: resolves },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof CopyButton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithText: Story = { args: { children: 'Copy key' } };
export const Disabled: Story = { args: { isDisabled: true } };
export const Failing: Story = { args: { clipboard: rejects } };
export const LongText: Story = { args: { children: 'Copy the full connection string for the production database replica '.repeat(2) } };
export const Dense: Story = {
  render: (args) => (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
      {Array.from({ length: 16 }, (_, i) => `k${i}`).map((id, i) => (
        <CopyButton key={id} {...args} value={`value-${i}`} label={`Copy value ${i + 1}`} />
      ))}
    </div>
  ),
};
