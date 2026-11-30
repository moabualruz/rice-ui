import type { Meta, StoryObj } from '@storybook/react-vite';

import { I18nProvider } from '../i18n/I18nProvider';
import { ProgressIndicator } from './ProgressIndicator';

const meta = {
  title: 'Status/ProgressIndicator',
  component: ProgressIndicator,
  args: { label: 'Uploading the report', value: 0.4, valueText: '4 of 10 files' },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof ProgressIndicator>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Indeterminate: Story = { args: { label: 'Checking the route', value: undefined, valueText: undefined } };
export const Started: Story = { args: { value: 0, valueText: '0 of 10 files' } };
export const Complete: Story = { args: { value: 1, valueText: '10 of 10 files' } };
export const Small: Story = { args: { size: 'sm', valueText: undefined } };
export const Large: Story = { args: { size: 'lg' } };
export const LongText: Story = { args: { valueText: 'Uploading 4 of 10 scanned documents from the shared inspection folder to the archive' } };
export const ArabicRtl: Story = {
  args: { label: 'جارٍ رفع التقرير', valueText: '٤ من ١٠ ملفات' },
  decorators: [
    (Story) => (
      <I18nProvider locale="ar">
        <Story />
      </I18nProvider>
    ),
  ],
};
