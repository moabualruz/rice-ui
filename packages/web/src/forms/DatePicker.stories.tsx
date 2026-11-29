import { CalendarDate, CalendarDateTime } from '@internationalized/date';
import type { Meta, StoryObj } from '@storybook/react-vite';

import { DatePicker } from './DatePicker';

const meta = {
  title: 'Forms/DatePicker',
  component: DatePicker,
  args: { label: 'Expires on', defaultValue: new CalendarDate(2026, 12, 31) },
  parameters: { layout: 'padded' },
} satisfies Meta<typeof DatePicker>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Empty: Story = { args: { defaultValue: undefined, description: 'Leave empty for a key that never expires.' } };
export const DateAndTime: Story = { args: { label: 'Starts at', granularity: 'minute', defaultValue: new CalendarDateTime(2026, 12, 1, 9, 30) } };
export const Bounded: Story = { args: { minValue: new CalendarDate(2026, 12, 1), maxValue: new CalendarDate(2027, 1, 31), description: 'Within the billing period.' } };
export const Disabled: Story = { args: { isDisabled: true } };
export const Invalid: Story = {
  args: { isRequired: true, defaultValue: undefined, isInvalid: true, errorMessage: 'Choose an expiry date.' },
};
export const LongText: Story = {
  args: {
    label: 'The date after which every key issued to this team stops being accepted by the gateway',
    description: 'Requests made with an expired key are refused with an authentication error and recorded in the audit log. '.repeat(3),
  },
};
export const Dense: Story = {
  render: () => (
    <div style={{ display: 'grid', gap: 8, gridTemplateColumns: 'repeat(auto-fill, minmax(12rem, 1fr))' }}>
      {Array.from({ length: 8 }, (_, i) => `d${i}`).map((id, i) => (
        <DatePicker key={id} label={`Window ${i + 1}`} defaultValue={new CalendarDate(2026, 12, i + 1)} />
      ))}
    </div>
  ),
};
