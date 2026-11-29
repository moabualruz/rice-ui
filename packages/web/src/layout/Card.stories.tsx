import type { Meta, StoryObj } from '@storybook/react-vite';

import { ActionButton } from '../aria/ActionButton';
import { Card } from './Card';

const meta = {
  title: 'Layout/Card',
  component: Card,
  args: { title: 'Spend this month', description: 'All keys of the team', children: '412.80 of 1,000.00' },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof Card>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithActions: Story = { args: { actions: <ActionButton small>Raise limit</ActionButton>, footer: 'Updated a minute ago' } };
export const Untitled: Story = { args: { title: undefined, description: undefined, children: 'A plain framed block.' } };
export const Empty: Story = { args: { children: undefined, description: 'Nothing recorded yet.' } };
export const LongText: Story = {
  args: {
    title: 'Spend for every key issued to every member of the organization over the current billing period',
    description: 'A long description that wraps. '.repeat(6),
    children: 'Body text. '.repeat(60),
  },
};
export const Dense: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fill, minmax(140px, 1fr))' }}>
      {Array.from({ length: 12 }, (_, i) => `c${i}`).map((id, i) => (
        <Card key={id} dense title={`Card ${i + 1}`}>{`${i * 7} requests`}</Card>
      ))}
    </div>
  ),
};
