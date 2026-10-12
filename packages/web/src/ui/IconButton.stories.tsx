import type { Meta, StoryObj } from '@storybook/react-vite';

import { IconButton } from './kit';

const meta = { title: 'Kit/IconButton', component: IconButton, args: { icon: 'i-check', label: 'Mark as done' } } satisfies Meta<typeof IconButton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Disabled: Story = { args: { disabled: true } };
export const LongLabel: Story = { args: { label: 'Release the claim and return this task to the open frontier for every agent' } };
