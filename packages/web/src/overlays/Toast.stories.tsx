import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { ActionButton } from '../aria/ActionButton';
import { createToastQueue, type ToastContent, ToastRegion } from './toast';

// A story owns one queue; the buttons add toasts, and `seed` shows some at once so the catalog gate sees them.
function Demo({ seed = [], limit }: { seed?: ToastContent[]; limit?: number }) {
  const [queue] = useState(() => {
    const q = createToastQueue({ limit });
    for (const content of seed) q.show(content);
    return q;
  });
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
      <ActionButton onPress={() => queue.show({ title: 'Export ready', description: 'audit.csv is in your downloads.', tone: 'success' })}>Show status</ActionButton>
      <ActionButton onPress={() => queue.show({ title: 'Export failed', description: 'The disk is full.', tone: 'danger' })}>Show error</ActionButton>
      <ToastRegion queue={queue} />
    </div>
  );
}

const meta = {
  title: 'Overlays/Toast',
  component: Demo,
  parameters: { layout: 'padded' },
} satisfies Meta<typeof Demo>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Showing: Story = {
  args: {
    seed: [
      { title: 'Export ready', description: 'audit.csv is in your downloads.', tone: 'success' },
      { title: 'Index rebuilding', tone: 'info' },
      { title: 'Retention window shortened', description: 'Logs older than 30 days will be removed tonight.', tone: 'warn', action: { label: 'Undo', onAction: () => {} } },
    ],
  },
};
export const ErrorState: Story = { args: { seed: [{ title: 'Export failed', description: 'The disk is full on /bulk.', tone: 'danger' }] } };
export const LongText: Story = {
  args: {
    seed: [
      {
        title: 'Restore of generation 42 finished with warnings for every connected repository and linked branch in the workspace',
        description: 'See the restore report. '.repeat(20),
        tone: 'warn',
      },
    ],
  },
};
export const Dense: Story = {
  args: { limit: 3, seed: Array.from({ length: 8 }, (_, i) => ({ title: `Notification ${i + 1}`, tone: 'info' as const })) },
};
export const NotificationToast: Story = {
  args: { seed: [{ title: 'Run 4821 finished', description: '3 jobs passed, 1 failed.', tone: 'warn', action: { label: 'View run', onAction: () => {} } }] },
};
