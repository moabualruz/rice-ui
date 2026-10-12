import type { Meta, StoryObj } from '@storybook/react-vite';

import { Button, ViewHead } from './kit';

const meta = {
  title: 'Kit/ViewHead',
  component: ViewHead,
  parameters: { layout: 'padded' },
  args: { title: 'Frontier', sub: 'Open work with no unresolved blockers.' },
} satisfies Meta<typeof ViewHead>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithActions: Story = { args: { actions: <Button variant="primary">Grab next</Button> } };
export const LongText: Story = {
  args: {
    title: 'Frontier of every repository linked to this workspace across all connected products',
    sub: 'Open work with no unresolved blockers, ordered by priority and then by the age of the oldest unresolved dependency. '.repeat(3),
    actions: <Button>Refresh</Button>,
  },
};
