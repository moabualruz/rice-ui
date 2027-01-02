import type { Meta, StoryObj } from '@storybook/react-vite';

import { Button } from './kit';

const LeadingIcon = () => (
  <svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
    <path d="M3 8h10M9 4l4 4-4 4" />
  </svg>
);

const meta = { title: 'Kit/Button', component: Button, args: { children: 'Grab' } } satisfies Meta<typeof Button>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Primary: Story = { args: { variant: 'primary' } };
export const PrimaryWithIcon: Story = { args: { variant: 'primary', leadingIcon: <LeadingIcon />, children: 'Continue' } };
export const Disabled: Story = { args: { disabled: true } };
export const Danger: Story = { args: { variant: 'danger', children: 'Delete' } };
export const LongLabel: Story = { args: { children: 'Release the claim and return this task to the open frontier for every agent' } };
export const Small: Story = { args: { small: true } };
