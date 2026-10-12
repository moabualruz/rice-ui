import type { Meta, StoryObj } from '@storybook/react-vite';

import { Skeleton } from './kit';

const meta = { title: 'Kit/Skeleton', component: Skeleton } satisfies Meta<typeof Skeleton>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Loading: Story = { args: { rows: 3, label: 'Loading the frontier' } };
export const LongLabel: Story = { args: { label: 'Loading the frontier, the claims and the latest generation of every linked repository' } };
export const Dense: Story = { args: { rows: 30 } };
