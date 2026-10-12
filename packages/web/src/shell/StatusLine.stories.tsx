import type { Meta, StoryObj } from '@storybook/react-vite';

import { StatusLine } from './StatusLine';

const meta = {
  title: 'Shell/StatusLine',
  component: StatusLine,
  args: {
    mode: 'NORMAL',
    children: 'frontier 12 ready, 3 blocked',
    hints: [
      [['↑', '↓'], 'move'],
      [['↵'], 'open'],
      [['/'], 'search'],
      [['esc'], 'close'],
    ],
  },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof StatusLine>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const NoHints: Story = { args: { hints: [] } };
export const LongText: Story = { args: { children: 'frontier 12 ready, 3 blocked, 1204 waiting on a source that did not answer within the time the view allows for one request' } };
