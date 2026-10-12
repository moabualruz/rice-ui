import type { Meta, StoryObj } from '@storybook/react-vite';

import { ActionButton } from '../aria/ActionButton';
import { Popover } from './Popover';

const meta = {
  title: 'Overlays/Popover',
  component: Popover,
  args: {
    trigger: <ActionButton>Filters</ActionButton>,
    'aria-label': 'Filters',
    children: (
      <>
        <p style={{ margin: 0 }}>Show only runs that failed in the last 24 hours.</p>
        <ActionButton variant="primary">Apply</ActionButton>
      </>
    ),
  },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof Popover>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Closed: Story = {};
export const Open: Story = { args: { defaultOpen: true } };
export const DisabledTrigger: Story = { args: { trigger: <ActionButton isDisabled>Filters</ActionButton> } };
export const LongText: Story = {
  args: {
    defaultOpen: true,
    children: <p style={{ margin: 0 }}>{'Every connected repository and every linked branch in the workspace is included in this filter. '.repeat(8)}</p>,
  },
};
export const Dense: Story = {
  args: {
    defaultOpen: true,
    children: (
      <ul style={{ margin: 0, paddingInlineStart: 18 }}>
        {Array.from({ length: 40 }, (_, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: a static demo list
          <li key={i}>{`branch-${i + 1}`}</li>
        ))}
      </ul>
    ),
  },
};
