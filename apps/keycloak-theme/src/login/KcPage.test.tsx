import { render, screen } from '@testing-library/react';
import axe from 'axe-core';
import { describe, expect, test } from 'vitest';
import { getKcContextMock } from '../test/mock';
import type { KcContext } from './KcContext';
import KcPage from './KcPage';

// Every login page renders through the rice-ui components from Keycloakify's mock context, with no axe violation
// (jsdom: no color contrast or region rule, which the real-Keycloak proof covers).
const PAGES: KcContext['pageId'][] = [
  'login.ftl',
  'login-username.ftl',
  'login-password.ftl',
  'login-passkeys-conditional-authenticate.ftl',
  'login-reset-password.ftl',
  'register.ftl',
  'login-update-profile.ftl',
  'idp-review-user-profile.ftl',
  'update-email.ftl',
  'login-update-password.ftl',
  'login-otp.ftl',
  'login-config-totp.ftl',
  'login-reset-otp.ftl',
  'login-recovery-authn-code-config.ftl',
  'login-recovery-authn-code-input.ftl',
  'webauthn-authenticate.ftl',
  'webauthn-register.ftl',
  'webauthn-error.ftl',
  'select-authenticator.ftl',
  'login-oauth2-device-verify-user-code.ftl',
  'login-x509-info.ftl',
  'info.ftl',
  'error.ftl',
  'terms.ftl',
  'login-verify-email.ftl',
  'login-page-expired.ftl',
  'logout-confirm.ftl',
  'login-idp-link-confirm.ftl',
  'login-idp-link-confirm-override.ftl',
  'login-idp-link-email.ftl',
  'link-idp-action.ftl',
  'delete-credential.ftl',
  'delete-account-confirm.ftl',
  'code.ftl',
  'login-oauth-grant.ftl',
  'select-organization.ftl',
  'saml-post-form.ftl',
  'frontchannel-logout.ftl',
];

describe('every page', () => {
  for (const pageId of PAGES)
    test(`${pageId} renders with a heading and no axe violation`, async () => {
      HTMLFormElement.prototype.submit = () => undefined;
      const { container } = render(<KcPage kcContext={getKcContextMock({ pageId }) as KcContext} />);
      expect(await screen.findByRole('heading', { level: 1 })).toBeVisible();
      expect(container.querySelector(`[data-kc-page="${pageId}"]`)).not.toBeNull();
      const result = await axe.run(container, { rules: { 'color-contrast': { enabled: false }, region: { enabled: false } } });
      expect(result.violations.map((v) => v.id)).toEqual([]);
    });
});

test('the login page shows what the realm allows', async () => {
  const kcContext = getKcContextMock({
    pageId: 'login.ftl',
    overrides: {
      realm: { registrationAllowed: true, resetPasswordAllowed: true, rememberMe: true, password: true },
      social: { displayInfo: true, providers: [{ alias: 'gh', displayName: 'GitHub', providerId: 'github', loginUrl: '/broker/gh' }] },
    },
  });
  render(<KcPage kcContext={kcContext} />);
  expect(await screen.findByRole('link', { name: 'Register' })).toHaveAttribute('href', kcContext.url.registrationUrl);
  expect(screen.getByRole('link', { name: 'Forgot Password?' })).toHaveAttribute('href', kcContext.url.loginResetCredentialsUrl);
  expect(screen.getByRole('checkbox', { name: 'Remember me' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /GitHub/ })).toHaveAttribute('href', '/broker/gh');
  const form = screen.getByRole('textbox', { name: /Username or email/ }).closest('form');
  expect(form).toHaveAttribute('method', 'post');
  expect(form).toHaveAttribute('action', kcContext.url.loginAction);
});

test('the login page hides what the realm does not allow', async () => {
  render(<KcPage kcContext={getKcContextMock({ pageId: 'login.ftl', overrides: { realm: { registrationAllowed: false, resetPasswordAllowed: false, rememberMe: false } } })} />);
  await screen.findByRole('heading', { level: 1 });
  expect(screen.queryByRole('link', { name: 'Register' })).toBeNull();
  expect(screen.queryByRole('link', { name: 'Forgot Password?' })).toBeNull();
  expect(screen.queryByRole('checkbox', { name: 'Remember me' })).toBeNull();
});

describe('sign-in page variants', () => {
  test('passkeys, a hidden username with its field error and no password form', async () => {
    const base = getKcContextMock({ pageId: 'login.ftl' });
    const failing = { ...base.messagesPerField, existsError: () => true, getFirstError: () => 'Invalid password.' };
    const { unmount } = render(
      <KcPage
        kcContext={getKcContextMock({
          pageId: 'login.ftl',
          overrides: {
            usernameHidden: true,
            enableWebAuthnConditionalUI: true,
            authenticators: { authenticators: [{ credentialId: 'c1', label: 'Key', transports: { iconClass: '', displayNameProperties: [] }, createdAt: '' }] },
          } as never,
        })}
      />,
    );
    expect(await screen.findByRole('button', { name: /passkey/i })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: /Username/ })).toBeNull();
    unmount();
    render(<KcPage kcContext={{ ...getKcContextMock({ pageId: 'login.ftl', overrides: { usernameHidden: true, realm: { password: false } } }), messagesPerField: failing }} />);
    await screen.findByRole('heading', { level: 1 });
    expect(screen.queryByLabelText(/^Password/)).toBeNull();
  });

  test('username and password steps with errors, passkeys and reset', async () => {
    const base = getKcContextMock({ pageId: 'login-username.ftl' });
    const failing = { ...base.messagesPerField, existsError: () => true, getFirstError: () => 'Bad input.' };
    const pages = [
      { ...getKcContextMock({ pageId: 'login-username.ftl', overrides: { enableWebAuthnConditionalUI: true, login: { rememberMe: 'on' } } as never }), messagesPerField: failing },
      {
        ...getKcContextMock({ pageId: 'login-password.ftl', overrides: { enableWebAuthnConditionalUI: true, realm: { resetPasswordAllowed: true } } as never }),
        messagesPerField: failing,
      },
      { ...getKcContextMock({ pageId: 'login-reset-password.ftl', overrides: { realm: { duplicateEmailsAllowed: true } } }), messagesPerField: failing },
      getKcContextMock({ pageId: 'login-passkeys-conditional-authenticate.ftl', overrides: { usernameHidden: true } as never }),
    ];
    for (const kcContext of pages) {
      const { unmount } = render(<KcPage kcContext={kcContext as never} />);
      expect(await screen.findByRole('heading', { level: 1 })).toBeVisible();
      expect(screen.getAllByText(/Bad input\.|passkey/i).length).toBeGreaterThan(0);
      unmount();
    }
  });
});
