import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { I18nProvider } from '../i18n';
import { capturePosts, entries } from '../test/authPost';
import { a11yViolations } from '../test/axe';
import { OtpSetup } from './OtpSetup';

const record = capturePosts();
const apps = ['FreeOTP', 'Google Authenticator'];

test('scan mode shows the steps, the apps and the QR image; it posts totp, userLabel, logout-sessions and the hidden fields', async () => {
  const user = userEvent.setup();
  render(
    <OtpSetup
      mode="scan"
      qrCode="iVBORw0KGgo="
      secret="JBSW Y3DP"
      supportedApps={apps}
      switchMode={{ label: 'Unable to scan?', href: '/manual' }}
      logoutOtherSessions
      deviceNameRequired
      formAction="/required-action"
      hiddenFields={{ totpSecret: 'JBSWY3DP', mode: 'scan' }}
    />,
  );
  const image = screen.getByRole('img', { name: 'QR code for the authenticator application' });
  expect(image).toHaveAttribute('src', 'data:image/png;base64,iVBORw0KGgo=');
  expect(screen.getByText('FreeOTP')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Unable to scan?' })).toHaveAttribute('href', '/manual');
  expect(screen.queryByText('JBSW Y3DP')).toBeNull();
  await user.type(screen.getByRole('textbox', { name: /One-time code/ }), '654321');
  await user.type(screen.getByRole('textbox', { name: /Device name/ }), 'Phone');
  await user.click(screen.getByRole('checkbox', { name: 'Sign out from other devices' }));
  await user.click(screen.getByRole('button', { name: 'Save' }));
  const [post] = record.posts;
  expect(entries(post, 'totp')).toEqual(['654321']);
  expect(entries(post, 'userLabel')).toEqual(['Phone']);
  expect(entries(post, 'logout-sessions')).toEqual(['on']);
  expect(entries(post, 'totpSecret')).toEqual(['JBSWY3DP']);
  expect(entries(post, 'mode')).toEqual(['scan']);
  expect(await a11yViolations()).toEqual([]);
});

test('manual mode shows the key and the details; onSubmit gets the values; errors show', async () => {
  const user = userEvent.setup();
  const onSubmit = vi.fn();
  render(
    <OtpSetup
      mode="manual"
      secret="JBSW Y3DP"
      supportedApps={[]}
      details={{ type: 'Time-based', algorithm: 'SHA1', digits: '6', interval: '30 seconds' }}
      errors={{ code: 'Invalid code.', deviceName: 'Name the device.' }}
      logoutOtherSessions="checked"
      onSubmit={onSubmit}
      testID="otp"
    />,
  );
  expect(screen.getByTestId('otp-key')).toHaveTextContent('JBSW Y3DP');
  expect(screen.getByText('Type Time-based, algorithm SHA1, 6 digits, 30 seconds')).toBeInTheDocument();
  expect(screen.queryByRole('img')).toBeNull();
  expect(screen.getByText('Invalid code.')).toBeInTheDocument();
  expect(screen.getByText('Name the device.')).toBeInTheDocument();
  await user.type(screen.getByTestId('otp-code'), '111111');
  await user.click(screen.getByRole('button', { name: 'Save' }));
  expect(onSubmit).toHaveBeenCalledWith({ code: '111111', deviceName: '', logoutOtherSessions: true });
  expect(record.posts).toHaveLength(0);
});

test('the words come from the Arabic catalog, labels win, and the form mirrors', () => {
  render(
    <I18nProvider locale="ar" messages={{ 'otpSetup.qrAlt': 'رمز الاستجابة السريعة', 'otpSetup.code': 'رمز' }}>
      <OtpSetup mode="scan" qrCode="x" secret="k" supportedApps={apps} labels={{ submit: 'حفظ' }} />
    </I18nProvider>,
  );
  expect(screen.getByRole('img', { name: 'رمز الاستجابة السريعة' })).toBeInTheDocument();
  expect(screen.getByRole('textbox', { name: /رمز/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'حفظ' }).closest('[dir]')).toHaveAttribute('dir', 'rtl');
});
