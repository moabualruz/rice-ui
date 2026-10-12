import type { Meta, StoryObj } from '@storybook/react-vite';

import { Legend, LegendItem, LegendTitle } from './kit';

const meta = { title: 'Kit/Legend', component: Legend, args: { label: 'Series', children: null } } satisfies Meta<typeof Legend>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  render: (args) => (
    <Legend {...args}>
      <LegendTitle>Series</LegendTitle>
      <LegendItem>Builds</LegendItem>
      <LegendItem>Tests</LegendItem>
    </Legend>
  ),
};
export const LongText: Story = {
  render: (args) => (
    <Legend {...args}>
      <LegendTitle>Series</LegendTitle>
      <LegendItem>Builds that finished before the freshness budget of the source expired</LegendItem>
      <LegendItem>Tests that were skipped because an earlier stage did not complete</LegendItem>
    </Legend>
  ),
};
export const Dense: Story = {
  render: (args) => (
    <Legend {...args}>
      <LegendTitle>Series</LegendTitle>
      {Array.from({ length: 18 }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a static demo list
        <LegendItem key={i}>{`lane ${i + 1}`}</LegendItem>
      ))}
    </Legend>
  ),
};
