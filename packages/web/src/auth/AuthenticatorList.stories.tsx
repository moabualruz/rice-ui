import type { Meta, StoryObj } from '@storybook/react-vite';

import { I18nProvider } from '../i18n';
import { AuthenticatorList } from './AuthenticatorList';

const meta = {
  title: 'Auth/AuthenticatorList',
  component: AuthenticatorList,
  args: {
    options: [
      { id: 'e1', title: 'Authenticator application', description: 'Enter a verification code from the authenticator application.' },
      { id: 'e2', title: 'Security key', description: 'Use your security key or passkey to sign in.' },
      { id: 'e3', title: 'Recovery code' },
    ],
    onSelect: () => {},
  },
} satisfies Meta<typeof AuthenticatorList>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const PostsToKeycloak: Story = { args: { formAction: '#login-actions/authenticate', hiddenFields: { tab_id: 't1' }, onSelect: undefined } };
export const Empty: Story = { args: { options: [] } };
export const LongText: Story = {
  args: {
    options: [
      {
        id: 'e1',
        title: 'Sign in with the authenticator application installed on your registered mobile phone',
        description: 'Open the application, find the entry for this account and enter the six digit code it shows; the code changes every thirty seconds.',
      },
      { id: 'e2', title: 'Sicherheitsschluesselanmeldungsverfahren' },
    ],
  },
};
export const Dense: Story = {
  args: { options: Array.from({ length: 10 }, (_, i) => ({ id: `e${i}`, title: `Method ${i + 1}`, description: 'A short description of the method.' })) },
};
// The kit i18n and RTL contract (docs/i18n.md): the product's Arabic catalog through I18nProvider, mirrored right to left.
export const ArabicRtl: Story = {
  args: {
    options: [
      { id: 'e1', title: 'تطبيق المصادقة', description: 'أدخل رمز التحقق من تطبيق المصادقة.' },
      { id: 'e2', title: 'مفتاح الأمان' },
    ],
  },
  decorators: [
    (Story) => (
      <I18nProvider locale="ar" messages={{ 'authenticatorList.heading': 'اختر طريقة تسجيل الدخول' }}>
        <Story />
      </I18nProvider>
    ),
  ],
};
