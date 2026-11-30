import type { Meta, StoryObj } from '@storybook/react-vite';

import { I18nProvider } from '../i18n/I18nProvider';
import { InlineStatus } from './InlineStatus';

const meta = {
  title: 'Status/InlineStatus',
  component: InlineStatus,
  args: { status: { kind: 'saving' } },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof InlineStatus>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Pending: Story = { args: { status: { kind: 'pending', reference: 'op-7f3a' } } };
export const Completed: Story = { args: { status: { kind: 'completed' } } };
export const Invalid: Story = { args: { status: { kind: 'invalid', count: 3 } } };
export const Conflict: Story = { args: { status: { kind: 'conflict', reason: 'stale-revision', serverRevision: 12 } } };
export const Denied: Story = { args: { status: { kind: 'denied', reason: 'forbidden' } } };
export const Unknown: Story = { args: { status: { kind: 'unknown', reference: 'op-7f3a' } } };
export const ReadOnly: Story = { args: { status: { kind: 'readonly', reason: 'Archived records cannot change.' } } };
export const Stale: Story = { args: { status: { kind: 'stale', observedAt: '28 Nov 2026, 10:00' } } };
export const Offline: Story = { args: { status: { kind: 'offline' } } };
export const LongText: Story = {
  args: {
    status: { kind: 'readonly', reason: 'This record belongs to a closed reporting period, so every field is locked until an administrator reopens the period. '.repeat(3) },
  },
};
export const ArabicRtl: Story = {
  decorators: [
    (Story) => (
      <I18nProvider locale="ar" messages={{ 'controlStatus.saving': 'جارٍ الحفظ' }}>
        <Story />
      </I18nProvider>
    ),
  ],
};
