import type { Meta, StoryObj } from '@storybook/react-vite';

import { CountText } from './states';

const meta = { title: 'Data/CountText', component: CountText, args: { count: { state: 'observed', value: 1204 }, unit: 'events' } } satisfies Meta<typeof CountText>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const ObservedZero: Story = { args: { count: { state: 'observed', value: 0 } } };
export const Unknown: Story = { args: { count: { state: 'unavailable' }, unit: undefined } };
