import type { Meta, StoryObj } from '@storybook/react-vite';

import { ActionButton } from '../aria/ActionButton';
import { Notice } from './Notice';

const meta = {
  title: 'Overlays/Notice',
  component: Notice,
  args: { title: 'Partial results', tone: 'info', children: 'Two of five sources answered. The rest are shown as unknown.' },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof Notice>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Success: Story = { args: { tone: 'success', title: 'Synced', children: 'All sources answered.' } };
export const Warning: Story = { args: { tone: 'warn', title: 'Retention preview', children: '1,204 events will be removed.', actions: <ActionButton small>Review</ActionButton> } };
export const ErrorState: Story = {
  args: { tone: 'danger', title: 'Sync failed', children: 'The source did not answer in time.', actions: <ActionButton small>Retry</ActionButton> },
};
export const LongText: Story = { args: { children: 'Every connected repository and every linked branch in the workspace is included in this view. '.repeat(10) } };
