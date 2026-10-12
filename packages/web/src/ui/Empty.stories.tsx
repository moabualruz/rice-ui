import type { Meta, StoryObj } from '@storybook/react-vite';

import { Button, Empty } from './kit';

const meta = { title: 'Kit/Empty', component: Empty, args: { title: 'Nothing here yet', children: 'Work appears here once an agent claims a task.' } } satisfies Meta<typeof Empty>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithAction: Story = { args: { action: <Button variant="primary">Create a task</Button> } };
export const ErrorState: Story = { args: { bad: true, icon: 'i-alert', title: 'The source is unavailable', children: 'The status could not be observed.' } };
export const LongText: Story = {
  args: {
    title: 'No generations match the filters you applied to this repository and its linked branches',
    children: 'Remove a filter, widen the time range or pick another repository. '.repeat(6),
  },
};
