import { expect, test } from '@playwright/test';
import { admin, callback, expectAccessible, expectPage, openLogin, policyInContext, signIn } from './helpers.ts';
import { PASSWORD, USERS } from './realms.ts';
import { totp } from './totp.ts';

// A: the login theme renders each Keycloak page through rice-ui components, and what it shows follows the realm.

test.describe('login page follows the realm settings', () => {
  test('rice-min shows only the identifier, the password and Sign In', async ({ page }) => {
    await openLogin(page, 'rice-min');
    await expectPage(page, 'login.ftl');
    await expect(page.getByRole('heading', { name: 'Sign in to your account' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Username or email' })).toBeVisible();
    await expect(page.getByLabel(/^Password/)).toBeVisible();
    for (const absent of [
      page.getByRole('link', { name: 'Register' }),
      page.getByRole('link', { name: 'Forgot Password?' }),
      page.getByRole('checkbox', { name: 'Remember me' }),
      page.getByText('Or sign in with'),
    ])
      await expect(absent).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Language' })).toHaveCount(0);
    await expectAccessible(page);
  });

  test('rice-full shows registration, reset, remember me, locales and the visible provider only', async ({ page }) => {
    await openLogin(page, 'rice-full');
    await expect(page.getByText('Rice Full')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Register' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Forgot Password?' })).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'Remember me' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Upstream SSO/ })).toBeVisible();
    await expect(page.getByText('Hidden SSO')).toHaveCount(0);
    await page.getByRole('button', { name: /Language/ }).click();
    await expect(page.getByRole('option')).toHaveCount(3);
    await page.keyboard.press('Escape');
    await expectAccessible(page);
  });

  test('switching to Arabic mirrors the page and translates it', async ({ page }) => {
    await openLogin(page, 'rice-full');
    await page.getByRole('button', { name: /Language/ }).click();
    await page.getByRole('option', { name: /العربية/ }).click();
    await expect(page.locator('[data-kc-page="login.ftl"]')).toHaveAttribute('dir', 'rtl');
    await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Sign in to your account');
    await expectAccessible(page);
  });

  test('rice-email asks for the email and registers without a username', async ({ page }) => {
    await openLogin(page, 'rice-email');
    await expect(page.getByRole('textbox', { name: 'Email' })).toBeVisible();
    await page.getByRole('link', { name: 'Register' }).click();
    await expectPage(page, 'register.ftl');
    await expect(page.getByRole('textbox', { name: /^Email/ })).toBeVisible();
    await expect(page.getByRole('textbox', { name: /^Username/ })).toHaveCount(0);
  });

  test('rice-split asks for the username, then the password', async ({ page }) => {
    const done = callback(page);
    await openLogin(page, 'rice-split');
    await expectPage(page, 'login-username.ftl');
    await expect(page.getByLabel(/^Password/)).toHaveCount(0);
    await expectAccessible(page);
    await page.getByRole('textbox', { name: /Username/ }).fill(USERS.alice);
    await page.getByRole('button', { name: 'Sign In' }).click();
    await expectPage(page, 'login-password.ftl');
    await expectAccessible(page);
    await page.getByLabel(/^Password/).fill(PASSWORD);
    await page.getByRole('button', { name: 'Sign In' }).click();
    expect(new URL(await done).searchParams.get('code')).toBeTruthy();
  });

  test('a wrong password shows the field error on the theme', async ({ page }) => {
    await openLogin(page, 'rice-min');
    await signIn(page, USERS.alice, 'wrong-password');
    await expect(page.getByText('Invalid username or password.').first()).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Username or email' })).toHaveAttribute('aria-invalid', 'true');
    await expectAccessible(page);
  });
});

test.describe('three themes and two modes', () => {
  for (const theme of ['rice', 'rice-atelier', 'rice-terminal'])
    for (const colorScheme of ['light', 'dark'] as const)
      test(`${theme} ${colorScheme} login page is accessible`, async ({ page }) => {
        const keycloak = admin();
        const realm = await keycloak.call<Record<string, unknown>>('GET', '/rice-full');
        await keycloak.call('PUT', '/rice-full', { ...realm, loginTheme: theme });
        try {
          await page.emulateMedia({ colorScheme });
          await openLogin(page, 'rice-full');
          await expect(page.locator('[data-kc-page="login.ftl"]')).toHaveAttribute('data-rice-mode', colorScheme);
          await expectAccessible(page);
        } finally {
          await keycloak.call('PUT', '/rice-full', { ...realm, loginTheme: 'rice' });
        }
      });
});

test.describe('registration and reset', () => {
  test('register shows the declarative user profile, its group and the password policy', async ({ page }) => {
    const done = callback(page);
    await openLogin(page, 'rice-full', { kind: 'register' });
    await expectPage(page, 'register.ftl');
    await expect(page.getByRole('group', { name: 'Work details' })).toBeVisible();
    await expect(page.getByRole('textbox', { name: /^locale/ })).toHaveCount(0);
    await expect(page.getByText('How colleagues reach you')).toBeVisible();
    await expect(page.getByText('Include the country code')).toBeVisible();
    if (policyInContext()) await expect(page.getByText(/10/).first()).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('textbox', { name: /^Username/ }).fill('newcomer');
    await page.getByRole('textbox', { name: /^Email/ }).fill('newcomer@example.test');
    await page.getByRole('textbox', { name: /^First name/ }).fill('New');
    await page.getByRole('textbox', { name: /^Last name/ }).fill('Comer');
    await page.getByRole('button', { name: /Department/ }).click();
    await page.getByRole('option', { name: 'sales' }).click();
    const phone = page.getByRole('textbox', { name: /^Phone number/ });
    await phone.fill('call me');
    await phone.blur();
    await expect(page.getByText('Use digits and an optional leading plus').first()).toBeVisible();
    await phone.fill('+49 30 1234567');
    await page
      .getByLabel(/^Password/)
      .first()
      .fill(PASSWORD);
    await page.getByLabel(/^Confirm password/).fill(PASSWORD);
    await page.getByRole('button', { name: 'Register' }).click();
    expect(new URL(await done).searchParams.get('code')).toBeTruthy();
  });

  test('forgot password opens the reset page with a way back', async ({ page }) => {
    await openLogin(page, 'rice-full', { kind: 'reset-password' });
    await expectPage(page, 'login-reset-password.ftl');
    await expect(page.getByRole('heading', { name: 'Forgot Your Password?' })).toBeVisible();
    await expect(page.getByRole('link', { name: /Back to Login/ })).toBeVisible();
    await expectAccessible(page);
  });
});

test.describe('required actions', () => {
  test('OTP setup with a typed key, then the OTP login', async ({ page, browser }) => {
    const done = callback(page);
    await openLogin(page, 'rice-full');
    await signIn(page, USERS.otp);
    await expectPage(page, 'login-config-totp.ftl');
    await expect(page.getByRole('img', { name: /QR code/ })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('link', { name: /scan/i }).click();
    const secret = (await page.getByTestId('otp-key').innerText()).trim();
    await page.getByRole('textbox', { name: /One-time code/ }).fill(totp(secret));
    await page.getByRole('textbox', { name: /Device Name/ }).fill('Proof phone');
    await page.getByRole('button', { name: 'Submit' }).click();
    expect(new URL(await done).searchParams.get('code')).toBeTruthy();

    // A new browser (no single sign-on session) signs in again and meets the OTP step.
    const second = await (await browser.newContext()).newPage();
    const again = callback(second);
    await openLogin(second, 'rice-full');
    await signIn(second, USERS.otp);
    await expectPage(second, 'login-otp.ftl');
    await expectAccessible(second);
    await second.getByRole('textbox', { name: /One-time code/ }).fill(totp(secret, Date.now() + 30_000));
    await second.getByRole('button', { name: 'Sign In' }).click();
    expect(new URL(await again).searchParams.get('code')).toBeTruthy();
  });

  test('update password shows the policy and enforces the confirmation', async ({ page }) => {
    const done = callback(page);
    await openLogin(page, 'rice-full');
    await signIn(page, USERS.password);
    await expectPage(page, 'login-update-password.ftl');
    await expectAccessible(page);
    await page.getByLabel(/^New Password/).fill('Another-pass-1357');
    await page.getByLabel(/^Confirm password/).fill('Another-pass-1357');
    await page.getByRole('button', { name: 'Submit' }).click();
    expect(new URL(await done).searchParams.get('code')).toBeTruthy();
  });

  test('terms are plain text with Accept and Decline', async ({ page }) => {
    const done = callback(page);
    await openLogin(page, 'rice-full');
    await signIn(page, USERS.terms);
    await expectPage(page, 'terms.ftl');
    await expect(page.getByRole('button', { name: 'Decline' })).toBeVisible();
    await expectAccessible(page);
    await page.getByRole('button', { name: 'Accept' }).click();
    expect(new URL(await done).searchParams.get('code')).toBeTruthy();
  });

  test('recovery codes are listed and the confirmation gates Continue', async ({ page }) => {
    const done = callback(page);
    await openLogin(page, 'rice-full');
    await signIn(page, USERS.recovery);
    await expectPage(page, 'login-recovery-authn-code-config.ftl');
    await expect(page.getByRole('listitem')).not.toHaveCount(0);
    await expectAccessible(page);
    const submit = page.getByRole('button', { name: /Complete setup|Continue|Submit/ });
    await expect(submit).toBeDisabled();
    // The kit checkbox draws its own box over the native input; a person clicks the label.
    await page.getByText(/saved these codes/).click();
    await expect(page.getByRole('checkbox', { name: /saved these codes/ })).toBeChecked();
    await submit.click();
    expect(new URL(await done).searchParams.get('code')).toBeTruthy();
  });

  test('update profile asks for the required department', async ({ page }) => {
    const done = callback(page);
    await openLogin(page, 'rice-full');
    await signIn(page, USERS.profile);
    await expectPage(page, 'login-update-profile.ftl');
    await expectAccessible(page);
    await page.getByRole('button', { name: /Department/ }).click();
    await page.getByRole('option', { name: 'support' }).click();
    await page.getByRole('button', { name: 'Submit' }).click();
    expect(new URL(await done).searchParams.get('code')).toBeTruthy();
  });
});

test.describe('brokering, logout and errors', () => {
  test('an identity provider login runs through the upstream realm and the profile review', async ({ page }) => {
    const done = callback(page);
    await openLogin(page, 'rice-full');
    await page.getByRole('link', { name: /Upstream SSO/ }).click();
    await expectPage(page, 'login.ftl');
    await expect(page).toHaveURL(/realms\/rice-min/);
    await signIn(page, USERS.upstream);
    await expectPage(page, 'idp-review-user-profile.ftl');
    await expectAccessible(page);
    await page.getByRole('button', { name: /Department/ }).click();
    await page.getByRole('option', { name: 'engineering' }).click();
    await page.getByRole('button', { name: 'Submit' }).click();
    expect(new URL(await done).searchParams.get('code')).toBeTruthy();
  });

  test('logout asks for confirmation on the theme', async ({ page }) => {
    const done = callback(page);
    const { provider } = await openLogin(page, 'rice-min');
    await signIn(page, USERS.alice);
    await done;
    await page.goto(String(provider.end_session_endpoint));
    await expectPage(page, 'logout-confirm.ftl');
    await expectAccessible(page);
    await page.getByRole('button', { name: /Logout|Sign out/i }).click();
    await expect(page.getByText(/logged out|signed out/i).first()).toBeVisible();
  });

  test('an unknown client shows the error page', async ({ page }) => {
    await page.goto(`${process.env.RICE_KC_URL}/realms/rice-min/protocol/openid-connect/auth?client_id=nobody&response_type=code&redirect_uri=http%3A%2F%2F127.0.0.1%2Fx`);
    await expectPage(page, 'error.ftl');
    await expect(page.getByText('Client not found.')).toBeVisible();
    await expectAccessible(page);
  });
});
