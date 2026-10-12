import type { Meta, StoryObj } from '@storybook/react-vite';

import { ActionButton } from '../aria/ActionButton';
import { Tooltip } from './Tooltip';

const meta = {
  title: 'Overlays/Tooltip',
  component: Tooltip,
  args: { content: 'Re-run the failed jobs', children: <ActionButton>Retry</ActionButton> },
  parameters: { layout: 'padded' },
  decorators: [(Story) => <div style={{ paddingBlock: 48, paddingInline: 24 }}>{Story()}</div>],
} satisfies Meta<typeof Tooltip>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Open: Story = { args: { defaultOpen: true } };
export const DisabledTrigger: Story = { args: { children: <ActionButton isDisabled>Retry</ActionButton> } };
export const LongText: Story = {
  args: { defaultOpen: true, content: 'Re-runs every failed job of the release candidate on every connected repository and every linked branch in the workspace.' },
};
