import type { Meta, StoryObj } from '@storybook/react-vite';

import { I18nProvider } from '../i18n';
import { RecoveryCodes } from './RecoveryCodes';

const codes = (n: number) => Array.from({ length: n }, (_, i) => `${(4711 + i * 97).toString(36).toUpperCase()}-${(9301 + i * 49297).toString(36).toUpperCase()}`);

const meta = {
  title: 'Auth/RecoveryCodes',
  component: RecoveryCodes,
  args: { codes: codes(12), logoutOtherSessions: true, onSubmit: () => {} },
} satisfies Meta<typeof RecoveryCodes>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const PostsToKeycloak: Story = {
  args: {
    formAction: '#login-actions/required-action',
    hiddenFields: { generatedRecoveryAuthnCodes: codes(12).join(','), generatedAt: '1764547200000', userLabel: '' },
    actions: [{ label: 'Cancel', name: 'cancel-aia', value: 'true' }],
    onSubmit: undefined,
  },
};
export const Pending: Story = { args: { isPending: true } };
export const LongText: Story = {
  args: {
    labels: {
      intro:
        'Keep these codes somewhere safe, such as a password manager or a printed copy in a locked drawer. Each code signs you in once if you lose access to your phone, your security key or any other sign-in method you have set up.',
      confirm: 'I have saved these codes in a safe place outside this device and understand that they will not be shown again',
    },
  },
};
export const Dense: Story = { args: { codes: codes(30) } };
// The kit i18n and RTL contract (docs/i18n.md): the product's Arabic catalog through I18nProvider, mirrored right to left.
export const ArabicRtl: Story = {
  decorators: [
    (Story) => (
      <I18nProvider
        locale="ar"
        messages={{
          'recoveryCodes.intro': 'احتفظ بهذه الرموز في مكان آمن.',
          'recoveryCodes.list': 'رموز الاسترداد',
          'recoveryCodes.copy': 'نسخ الرموز',
          'recoveryCodes.copied': 'تم نسخ الرموز',
          'recoveryCodes.download': 'تنزيل الرموز',
          'recoveryCodes.confirm': 'لقد حفظت هذه الرموز',
          'recoveryCodes.logoutOtherSessions': 'تسجيل الخروج من الأجهزة الأخرى',
          'recoveryCodes.submit': 'متابعة',
        }}
      >
        <Story />
      </I18nProvider>
    ),
  ],
};
