import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { I18nProvider } from '../i18n';
import { DateTimeField } from './DateTimeField';

const zones = [
  { id: 'America/Toronto', label: 'Toronto' },
  { id: 'Asia/Amman', label: 'Amman' },
  { id: 'UTC', label: 'UTC' },
];

const meta = {
  title: 'Forms/DateTimeField',
  component: DateTimeField,
  args: { label: 'Pickup', value: { localDate: '2026-02-01', localTime: '10:30', zone: 'America/Toronto' }, zones, onChange: () => {} },
  parameters: { layout: 'padded' },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    return <DateTimeField {...args} value={value} onChange={setValue} />;
  },
} satisfies Meta<typeof DateTimeField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { description: 'The driver arrives within 15 minutes of this time.' } };
export const Empty: Story = { args: { value: { localDate: '', localTime: '', zone: 'UTC' } } };
export const Disabled: Story = { args: { isDisabled: true } };
export const ReadOnly: Story = { args: { isReadOnly: true, readOnlyReason: 'The pickup is confirmed.' } };
/** The clocks go back in Toronto on 2026-11-01, so 01:30 happens twice and the field asks which one. */
export const RepeatedTime: Story = { args: { value: { localDate: '2026-11-01', localTime: '01:30', zone: 'America/Toronto' } } };
/** The clocks go forward in Toronto on 2026-03-08, so 02:30 does not exist there. */
export const SkippedTime: Story = { args: { value: { localDate: '2026-03-08', localTime: '02:30', zone: 'America/Toronto' } } };
export const Invalid: Story = { args: { error: 'The depot is closed at this time.' } };
export const LongText: Story = {
  args: {
    label: 'The time the courier collects the parcel from the sender, in the time zone of the pickup address',
    description: 'This text is long on purpose so that it wraps instead of growing the page. '.repeat(3),
    error: 'The courier cannot reach this address at this time because the building closes earlier on public holidays. '.repeat(2),
  },
};
export const ArabicRtl: Story = {
  args: { label: 'الاستلام' },
  decorators: [
    (Story) => (
      <I18nProvider locale="ar" messages={{ 'dateTimeField.zone': 'المنطقة الزمنية ل{label}', 'dateTimeField.clear': 'مسح {label}' }}>
        <Story />
      </I18nProvider>
    ),
  ],
};
