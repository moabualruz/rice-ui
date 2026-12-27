import type { Meta, StoryObj } from '@storybook/react-vite';
import * as stylex from '@stylexjs/stylex';

import { x } from './kit';

function NativeSelect({ options }: { options: string[] }) {
  return (
    <select {...stylex.props(x.select)} aria-label="Job">
      {options.map((option) => (
        <option key={option}>{option}</option>
      ))}
    </select>
  );
}

const meta = {
  title: 'Kit/Native select',
  component: NativeSelect,
  parameters: { layout: 'padded' },
  args: { options: ['All jobs', 'Browser checks'] },
} satisfies Meta<typeof NativeSelect>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const LongText: Story = {
  args: { options: ['Browser and accessibility checks of the management pages (chromium, firefox, webkit), second attempt on the shared runner'] },
};
