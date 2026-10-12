import type { Meta, StoryObj } from '@storybook/react-vite';

import { RatioBar } from './RatioBar';

const meta = {
  title: 'Status/RatioBar',
  component: RatioBar,
  parameters: { layout: 'padded' },
  args: { label: 'Checks passed', ratio: { numerator: 7, denominator: 10 } },
} satisfies Meta<typeof RatioBar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const ObservedZero: Story = { args: { ratio: { numerator: 0, denominator: 10 } } };
export const WithUnknown: Story = { args: { ratio: { numerator: 5, denominator: 10, unknown: 3 } } };
export const NoItems: Story = { args: { ratio: { numerator: 0, denominator: 0 } } };
export const Unavailable: Story = { args: { ratio: { numerator: 0, denominator: 10, state: 'unavailable' } } };
export const Denied: Story = { args: { ratio: { numerator: 3, denominator: 10, state: 'denied' } } };
export const Danger: Story = { args: { tone: 'danger', ratio: { numerator: 2, denominator: 10 } } };
export const LongLabel: Story = { args: { label: 'Checks passed on the head commit of every open pull request across the organization' } };
export const Dense: Story = {
  render: (args) => (
    <div style={{ display: 'grid', gap: 8 }}>
      {Array.from({ length: 12 }, (_, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: a static demo list
        <RatioBar key={i} {...args} label={`Lane ${i + 1}`} ratio={{ numerator: i, denominator: 12, unknown: i % 4 }} />
      ))}
    </div>
  ),
};
