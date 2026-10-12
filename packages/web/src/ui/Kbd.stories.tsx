import type { Meta, StoryObj } from '@storybook/react-vite';

import { Button, Kbd } from './kit';

const meta = { title: 'Kit/Kbd', component: Kbd, args: { children: 'K' } } satisfies Meta<typeof Kbd>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const InButton: Story = {
  render: () => (
    <Button>
      Search <Kbd inButton>Ctrl</Kbd> <Kbd inButton>K</Kbd>
    </Button>
  ),
};
export const LongKeyName: Story = { args: { children: 'PageDown' } };
