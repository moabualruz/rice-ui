import type { Meta, StoryObj } from '@storybook/react-vite';

import { I18nProvider } from '../i18n/I18nProvider';
import { TaskCard } from './TaskCard';

const noop = () => {};
const approve = { id: 'approve', label: 'Approve', onPress: noop };
const view = { id: 'view', label: 'View details', intent: 'inspect' as const, onPress: noop };
const reassign = { id: 'reassign', label: 'Reassign', onPress: noop, permission: { kind: 'denied' as const } };

const meta = {
  title: 'Status/TaskCard',
  component: TaskCard,
  args: { title: 'Confirm pickup', reference: 'Trip TR-1042', status: { kind: 'dirty' }, owner: 'Dana', deadline: '29 Nov 2026', nextAction: approve, actions: [approve, view] },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof TaskCard>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const NoPermission: Story = { args: { actions: [approve, view, reassign] } };
export const Pending: Story = { args: { status: { kind: 'pending', reference: 'op-7f3a' } } };
export const Empty: Story = { args: { status: { kind: 'idle' }, owner: undefined, deadline: undefined, nextAction: undefined, actions: [] } };
export const Failed: Story = { args: { status: { kind: 'failed', retryable: false } } };
export const LongText: Story = {
  args: { title: 'Confirm the pickup window with the warehouse team and the driver before the customs cut off. '.repeat(2), reference: 'Trip TR-1042-ALPHA-NORTH-ROUTE' },
};
export const Compact: Story = { args: { density: 'compact' } };
export const ArabicRtl: Story = {
  args: { title: 'تأكيد الاستلام', reference: 'رحلة TR-1042', owner: 'دانة', deadline: '٢٩ نوفمبر', nextAction: { ...approve, label: 'موافقة' }, actions: [] },
  decorators: [
    (Story) => (
      <I18nProvider
        locale="ar"
        messages={{ 'taskCard.owner': 'المسؤول: {owner}', 'taskCard.due': 'الموعد: {deadline}', 'taskCard.actions': 'إجراءات المهمة', 'controlStatus.dirty': 'تغييرات غير محفوظة' }}
      >
        <Story />
      </I18nProvider>
    ),
  ],
};
