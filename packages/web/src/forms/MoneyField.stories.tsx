import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';

import { I18nProvider } from '../i18n';
import { MoneyField } from './MoneyField';

const meta = {
  title: 'Forms/MoneyField',
  component: MoneyField,
  args: { label: 'Amount', value: { text: '1250.50', currency: 'USD' }, currencies: ['USD', 'EUR', 'JOD', 'JPY'], minorUnits: { JOD: 3 }, onChange: () => {} },
  parameters: { layout: 'padded' },
  render: function Render(args) {
    const [value, setValue] = useState(args.value);
    return <MoneyField {...args} value={value} onChange={setValue} />;
  },
} satisfies Meta<typeof MoneyField>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Empty: Story = { args: { value: { text: '', currency: 'JOD' }, isRequired: true } };
export const Disabled: Story = { args: { isDisabled: true } };
export const ReadOnly: Story = { args: { isReadOnly: true, readOnlyReason: 'The invoice is issued.' } };
export const CurrencyLocked: Story = { args: { isCurrencyLocked: true } };
export const Invalid: Story = { args: { error: 'The refund cannot be larger than the payment.' } };
export const LongText: Story = {
  args: {
    label: 'The amount refunded to the original payment method, before any bank or card scheme fees are taken',
    description: 'This text is long on purpose so that it wraps instead of growing the page. '.repeat(3),
    error: 'The refund is larger than what is left of the payment after earlier partial refunds and adjustments. '.repeat(2),
  },
};
export const ArabicRtl: Story = {
  args: { label: 'المبلغ', value: { text: '١٢٣٫٤٥٦', currency: 'JOD' } },
  decorators: [
    (Story) => (
      <I18nProvider locale="ar" messages={{ 'moneyField.currency': 'عملة {label}', 'moneyField.exactAmount': 'المبلغ الدقيق: {amount}' }}>
        <Story />
      </I18nProvider>
    ),
  ],
};
