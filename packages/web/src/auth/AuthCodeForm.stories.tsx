import type { Meta, StoryObj } from '@storybook/react-vite';

import { I18nProvider } from '../i18n';
import { AuthCodeForm } from './AuthCodeForm';

const devices = [
  { id: 'c1', label: 'Phone' },
  { id: 'c2', label: 'Tablet' },
];

const meta = {
  title: 'Auth/AuthCodeForm',
  component: AuthCodeForm,
  args: { fieldName: 'otp', kind: 'otp', onSubmit: () => {} },
} satisfies Meta<typeof AuthCodeForm>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const TwoDevices: Story = { args: { credentials: devices, defaultCredentialId: 'c2', formAction: '#login-actions/authenticate', onSubmit: undefined } };
export const RecoveryCode: Story = {
  args: {
    fieldName: 'recoveryCodeInput',
    kind: 'text',
    labels: { code: 'Recovery code' },
    actions: [{ label: 'Try another way', name: 'tryAnotherWay', value: 'on' }],
    formAction: '#x',
  },
};
export const CredentialChoiceOnly: Story = { args: { fieldName: undefined, credentials: devices, labels: { submit: 'Continue' } } };
export const Pending: Story = { args: { isPending: true } };
export const InvalidCode: Story = { args: { error: 'Invalid authenticator code.' } };
export const LongText: Story = {
  args: {
    credentials: [
      { id: 'c1', label: 'The phone I use for work, registered on the first day at the office' },
      { id: 'c2', label: 'Ersatzgeraetfuerdiezweifaktorauthentifizierung' },
    ],
    error: 'The code you entered has expired or was already used; wait for the next code in the application and enter it again.',
  },
};
export const ManyDevices: Story = { args: { credentials: Array.from({ length: 8 }, (_, i) => ({ id: `c${i}`, label: `Device ${i + 1}` })) } };
// The kit i18n and RTL contract (docs/i18n.md): the product's Arabic catalog through I18nProvider, mirrored right to left.
export const ArabicRtl: Story = {
  args: {
    credentials: [
      { id: 'c1', label: 'الهاتف' },
      { id: 'c2', label: 'الجهاز اللوحي' },
    ],
  },
  decorators: [
    (Story) => (
      <I18nProvider
        locale="ar"
        messages={{ 'authCodeForm.code': 'رمز لمرة واحدة', 'authCodeForm.credential': 'الجهاز', 'authCodeForm.submit': 'تسجيل الدخول', 'field.required': 'مطلوب' }}
      >
        <Story />
      </I18nProvider>
    ),
  ],
};
