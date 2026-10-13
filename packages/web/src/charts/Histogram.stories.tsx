import type { Meta, StoryObj } from '@storybook/react-vite';

import { Histogram } from './Histogram';

const durations = Array.from({ length: 200 }, (_, i) => Math.round(20 + Math.abs(Math.sin(i * 1.7)) * 60 + (i % 13) * 3));

const meta = {
  title: 'Charts/Histogram',
  component: Histogram,
  parameters: { layout: 'padded' },
  args: { values: durations, label: 'Build time distribution', xTitle: 'Seconds', unit: ' s' },
} satisfies Meta<typeof Histogram>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithUnknownAndOutside: Story = { args: { values: [...durations, null, null, 900], min: 0, max: 150, bins: 10 } };
export const NoData: Story = { args: { values: [] } };
export const LongText: Story = {
  args: {
    label: 'The distribution of build times for every repository and every linked branch in the workspace over the whole quarter',
    xTitle: 'Seconds from the first job starting to the last job finishing',
  },
};
export const Dense: Story = { args: { bins: 30 } };
