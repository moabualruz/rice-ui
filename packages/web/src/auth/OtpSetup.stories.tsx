import type { Meta, StoryObj } from '@storybook/react-vite';

import { I18nProvider } from '../i18n';
import { OtpSetup } from './OtpSetup';

// A stand-in image: Keycloak hands the page the real QR code as a base64 PNG.
const QR = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const meta = {
  title: 'Auth/OtpSetup',
  component: OtpSetup,
  args: {
    mode: 'scan',
    qrCode: QR,
    secret: 'JBSW Y3DP EHPK 3PXP',
    supportedApps: ['FreeOTP', 'Google Authenticator', 'Microsoft Authenticator'],
    switchMode: { label: 'Unable to scan?', href: '#manual' },
    details: { type: 'Time-based', algorithm: 'SHA1', digits: '6', interval: '30 seconds' },
    logoutOtherSessions: true,
    onSubmit: () => {},
  },
} satisfies Meta<typeof OtpSetup>;
export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {};
export const Manual: Story = { args: { mode: 'manual', switchMode: { label: 'Scan a QR code instead', href: '#scan' } } };
export const PostsToKeycloak: Story = {
  args: { formAction: '#login-actions/required-action', hiddenFields: { totpSecret: 'JBSWY3DPEHPK3PXP', mode: 'scan' }, deviceNameRequired: true, onSubmit: undefined },
};
export const Pending: Story = { args: { isPending: true } };
export const Errors: Story = { args: { deviceNameRequired: true, errors: { code: 'Invalid authenticator code.', deviceName: 'Please specify device name.' } } };
export const LongText: Story = {
  args: {
    mode: 'manual',
    secret: 'JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP JBSW Y3DP EHPK 3PXP',
    supportedApps: ['An authenticator application with a very long product name that wraps onto several lines'],
    labels: { stepInstall: 'Install one of the following applications on your mobile phone or tablet, from the store of your device:' },
  },
};
// The kit i18n and RTL contract (docs/i18n.md): the product's Arabic catalog through I18nProvider, mirrored right to left.
export const ArabicRtl: Story = {
  args: { switchMode: { label: 'لا يمكنك المسح؟', href: '#manual' } },
  decorators: [
    (Story) => (
      <I18nProvider
        locale="ar"
        messages={{
          'otpSetup.stepInstall': 'ثبّت أحد هذه التطبيقات على هاتفك:',
          'otpSetup.stepScan': 'افتح التطبيق وامسح رمز الاستجابة السريعة.',
          'otpSetup.stepCode': 'أدخل الرمز الذي يظهره التطبيق ثم احفظ.',
          'otpSetup.qrAlt': 'رمز الاستجابة السريعة لتطبيق المصادقة',
          'otpSetup.code': 'رمز لمرة واحدة',
          'otpSetup.deviceName': 'اسم الجهاز',
          'otpSetup.logoutOtherSessions': 'تسجيل الخروج من الأجهزة الأخرى',
          'otpSetup.submit': 'حفظ',
          'field.required': 'مطلوب',
        }}
      >
        <Story />
      </I18nProvider>
    ),
  ],
};
