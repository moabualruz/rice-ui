import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { I18nProvider } from '../i18n';
import { DateField } from './DateField';

const meta = {
  title: 'Forms/DateField',
  component: DateField,
  args: { label: 'Departure', value: '2026-03-08', onChange: () => {} },
  parameters: { layout: 'padded' },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    return <DateField {...args} value={value} onChange={setValue} />;
  },
} satisfies Meta<typeof DateField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = { args: { description: 'The day you leave.' } };
export const Empty: Story = { args: { value: '', isRequired: true } };
export const Disabled: Story = { args: { isDisabled: true } };
export const ReadOnly: Story = { args: { isReadOnly: true, readOnlyReason: 'Booked trips keep their date.' } };
export const Invalid: Story = { args: { error: 'Choose a day after today.' } };
export const LongText: Story = {
  args: {
    label: 'The day the shipment leaves the warehouse, as printed on the export declaration and the carrier booking',
    description: 'This text is long on purpose so that it wraps instead of growing the page. '.repeat(3),
    error: 'The carrier does not collect on this day in this region, so choose another working day. '.repeat(2),
  },
};
// The kit i18n and RTL contract (docs/i18n.md): the product's Arabic catalog through I18nProvider, mirrored right to left.
export const ArabicRtl: Story = {
  args: { label: 'تاريخ المغادرة', isRequired: true },
  decorators: [
    (Story) => (
      <I18nProvider locale="ar" messages={{ 'field.required': 'مطلوب' }}>
        <Story />
      </I18nProvider>
    ),
  ],
};
