import type { Meta, StoryObj } from '@storybook/react-vite';

import { ActionButton } from './ActionButton';

const meta = { title: 'Aria/ActionButton', component: ActionButton, args: { children: 'Save changes' } } satisfies Meta<typeof ActionButton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Primary: Story = { args: { variant: 'primary' } };
export const Ghost: Story = { args: { variant: 'ghost' } };
export const Danger: Story = { args: { variant: 'danger', children: 'Delete' } };
export const Small: Story = { args: { small: true } };
export const Disabled: Story = { args: { isDisabled: true } };
