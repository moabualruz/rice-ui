import type { Meta, StoryObj } from '@storybook/react-vite';

import { Button } from './kit';

const meta = { title: 'Kit/Button', component: Button, args: { children: 'Grab' } } satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Primary: Story = { args: { variant: 'primary' } };
export const Disabled: Story = { args: { disabled: true } };
export const Danger: Story = { args: { variant: 'danger', children: 'Delete' } };
export const LongLabel: Story = { args: { children: 'Release the claim and return this task to the open frontier for every agent' } };
export const Small: Story = { args: { small: true } };
