import type { Meta, StoryObj } from '@storybook/react-vite';

import { Spark } from './charts';

const meta = { title: 'Charts/Spark', component: Spark, args: { values: [3, 5, 4, 8, 6, 9, 7] } } satisfies Meta<typeof Spark>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const NoData: Story = { args: { values: [] } };
export const Dense: Story = { args: { values: Array.from({ length: 400 }, (_, i) => Math.sin(i / 7) * 10 + (i % 5)), width: 240, height: 40 } };
