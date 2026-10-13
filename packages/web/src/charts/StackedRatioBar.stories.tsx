import type { Meta, StoryObj } from '@storybook/react-vite';

import { StackedRatioBar } from './StackedRatioBar';

const meta = {
  title: 'Charts/StackedRatioBar',
  component: StackedRatioBar,
  parameters: { layout: 'padded' },
  args: {
    label: 'Checks of the last run',
    segments: [
      { id: 'pass', label: 'Passed', count: 42 },
      { id: 'fail', label: 'Failed', count: 5 },
      { id: 'skip', label: 'Skipped', count: 3 },
    ],
  },
} satisfies Meta<typeof StackedRatioBar>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const WithUnknown: Story = { args: { unknown: 10 } };
export const NotAllReported: Story = { args: { unknown: 4, total: 80 } };
export const Empty: Story = { args: { segments: [{ id: 'pass', label: 'Passed', count: 0 }] } };
export const LongText: Story = {
  args: {
    label: 'Checks of the last run of every connected repository and every linked branch',
    segments: [
      { id: 'a', label: 'Passed on the first attempt without a retry', count: 420 },
      { id: 'b', label: 'Passed after a retry of the whole job', count: 52 },
      { id: 'c', label: 'Failed', count: 8 },
    ],
  },
};
export const Dense: Story = { args: { segments: Array.from({ length: 8 }, (_, i) => ({ id: `s${i}`, label: `Segment ${i + 1}`, count: 5 + i * 3 })) } };
