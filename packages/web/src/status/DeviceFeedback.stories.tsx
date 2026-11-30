import type { Meta, StoryObj } from '@storybook/react-vite';

import { I18nProvider } from '../i18n/I18nProvider';
import { DeviceFeedback } from './DeviceFeedback';

const noop = () => {};

const meta = {
  title: 'Status/DeviceFeedback',
  component: DeviceFeedback,
  args: { status: 'denied', onRetry: noop, onSettings: noop, onManual: noop },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof DeviceFeedback>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Busy: Story = { args: { busy: true } };
export const Unavailable: Story = { args: { status: 'unavailable', onRetry: undefined, onSettings: undefined, labels: { capability: 'microphone' } } };
export const Interrupted: Story = { args: { status: 'interrupted', onSettings: undefined, onManual: undefined } };
export const LongText: Story = {
  args: { status: 'error', detail: 'The photo could not be captured because the camera stopped responding while the document was being focused. '.repeat(3) },
};
export const ArabicRtl: Story = {
  decorators: [
    (Story) => (
      <I18nProvider
        locale="ar"
        messages={{
          'deviceFeedback.capability': 'الكاميرا',
          'deviceFeedback.denied': 'تم رفض الوصول إلى {capability}.',
          'deviceFeedback.retry': 'إعادة المحاولة',
          'deviceFeedback.settings': 'فتح الإعدادات',
          'deviceFeedback.manual': 'إدخال التفاصيل يدويًا',
        }}
      >
        <Story />
      </I18nProvider>
    ),
  ],
};
