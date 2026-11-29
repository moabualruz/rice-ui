import type { Meta, StoryObj } from '@storybook/react-vite';

import { I18nProvider } from '../i18n/I18nProvider';
import { Banner } from './Banner';

const items = [
  { field: 'name', label: 'Name', mine: 'North route', current: 'South route' },
  { field: 'note', label: 'Note', mine: '', current: 'Call the driver first' },
];
const noop = () => {};

const meta = { title: 'Status/Banner', component: Banner, parameters: { layout: 'padded' } } satisfies Meta<typeof Banner>;
export default meta;
type Story = StoryObj<typeof Banner>;

export const Default: Story = {
  render: () => (
    <Banner
      kind="errors"
      errors={[
        { id: 'name', label: 'Name', message: 'Enter a name.' },
        { id: 'date', label: 'Pickup date', message: 'Choose a date after today.' },
      ]}
      onNavigate={noop}
    />
  ),
};
export const Conflict: Story = { render: () => <Banner kind="conflict" items={items} serverRevision={12} onKeepMine={noop} onUseCurrent={noop} /> };
export const Recovery: Story = { render: () => <Banner kind="recovery" subject="trip" savedAt="28 Nov 2026, 10:00" onRestore={noop} onDiscard={noop} /> };
export const RecoveryReview: Story = {
  render: () => (
    <Banner kind="recovery" subject="trip" serverRevision={12} onRestore={noop} onDiscard={noop} resolution={{ items, serverRevision: 12, onKeepMine: noop, onUseCurrent: noop }} />
  ),
};
export const ManyErrors: Story = {
  render: () => <Banner kind="errors" errors={Array.from({ length: 14 }, (_, i) => ({ id: `f${i}`, label: `Field ${i + 1}`, message: 'Required.' }))} onNavigate={noop} />,
};
export const LongText: Story = {
  render: () => (
    <Banner
      kind="conflict"
      items={[{ field: 'note', label: 'Delivery instructions', mine: 'Leave the parcel with the concierge. '.repeat(6), current: 'Call before arriving. '.repeat(6) }]}
      onKeepMine={noop}
      onUseCurrent={noop}
    />
  ),
};
export const ArabicRtl: Story = {
  render: () => (
    <I18nProvider locale="ar" messages={{ 'banner.keepMine': 'الإبقاء على قيمتي', 'banner.useCurrent': 'استخدام القيمة الحالية', 'banner.conflictGroup': 'تغييرات متعارضة' }}>
      <Banner kind="conflict" items={items} serverRevision={12} onKeepMine={noop} onUseCurrent={noop} />
    </I18nProvider>
  ),
};
