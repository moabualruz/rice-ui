import {
  type AdminIdentityProviderRepresentation,
  type AdminRealmRepresentation,
  createAccountClient,
  loadRealmSettings,
  projectPublicLoginSettings,
  signInEntryView,
} from '@moabualruz/rice-ui-core/auth';
import { exchangeCode } from '@moabualruz/rice-ui-core/oidc';
import { expect, test } from '@playwright/test';
import { admin, callback, expectPage, issuer, loopback, openLogin, promptCreate, signIn } from './helpers.ts';
import { APP_CLIENT, appRedirect, USERS } from './realms.ts';

// B: what an in-app screen reads from a real realm, and the redirects and embedded calls it makes.

async function projection(realm: string) {
  const keycloak = admin();
  const representation = await keycloak.call<AdminRealmRepresentation>('GET', `/${realm}`);
  const providers = await keycloak.call<AdminIdentityProviderRepresentation[]>('GET', `/${realm}/identity-provider/instances`);
  return projectPublicLoginSettings(representation, providers);
}

test.describe('realm settings drive the entry screen', () => {
  test('discovery alone states registration and nothing else', async () => {
    const full = await loadRealmSettings({ ...loopback, issuer: issuer('rice-full') });
    expect([full.registrationAllowed, full.sources.registrationAllowed, full.resetPasswordAllowed]).toEqual(
      // Before 26.1 discovery has no prompt values at all, so registration stays unstated (hidden).
      promptCreate() ? [true, 'discovery', undefined] : [undefined, undefined, undefined],
    );
    const min = await loadRealmSettings({ ...loopback, issuer: issuer('rice-min') });
    expect(min.registrationAllowed).toBe(promptCreate() ? false : undefined);
    expect(signInEntryView(full)).toMatchObject({ register: promptCreate(), resetPassword: false, identityProviders: [], locales: [] });
  });

  test('with the product projection each realm shows its own parts', async () => {
    const views = Object.fromEntries(
      await Promise.all(
        ['rice-min', 'rice-full', 'rice-email', 'rice-split'].map(async (realm) => [
          realm,
          signInEntryView(await loadRealmSettings({ ...loopback, issuer: issuer(realm), loginSettings: await projection(realm) }), { askIdentifier: true }),
        ]),
      ),
    );
    expect(views['rice-min']).toEqual({ title: 'rice-min', identifier: 'usernameOrEmail', register: false, resetPassword: false, identityProviders: [], locales: [] });
    expect(views['rice-full']).toMatchObject({ title: 'Rice Full', register: true, resetPassword: true, identityProviders: [{ alias: 'upstream', displayName: 'Upstream SSO' }] });
    // Keycloak keeps supported locales as a set, so their order is not stated.
    expect(views['rice-full'].locales.map((l: { tag: string }) => l.tag).sort()).toEqual(['ar', 'de', 'en']);
    expect(views['rice-email']).toMatchObject({ identifier: 'email', register: true });
    const full = await loadRealmSettings({ ...loopback, issuer: issuer('rice-full'), loginSettings: await projection('rice-full') });
    expect(full.passwordPolicy).toEqual({ length: 10, digits: 1, upperCase: 1, notUsername: true });
  });
});

test.describe('every redirect lands on the intended theme page', () => {
  test('register, reset, provider, locale and login hint', async ({ page }) => {
    await openLogin(page, 'rice-full', { kind: 'register' });
    await expectPage(page, 'register.ftl');
    await openLogin(page, 'rice-full', { kind: 'reset-password' });
    await expectPage(page, 'login-reset-password.ftl');
    await openLogin(page, 'rice-full', { kind: 'identity-provider', alias: 'upstream' });
    await expect(page).toHaveURL(/realms\/rice-min\/protocol\/openid-connect\/auth/);
    await openLogin(page, 'rice-full', { kind: 'sign-in' }, 'ar');
    await expect(page.locator('[data-kc-page="login.ftl"]')).toHaveAttribute('dir', 'rtl');
    await openLogin(page, 'rice-full', { kind: 'sign-in', loginHint: USERS.alice });
    await expect(page.getByRole('textbox', { name: 'Username or email' })).toHaveValue(USERS.alice);
  });
});

test.describe('code flow with PKCE, then the embedded profile', () => {
  test('sign in, exchange the code, read and update the profile through the Account REST API', async ({ page }) => {
    const done = callback(page);
    const { pkce, provider } = await openLogin(page, 'rice-full');
    await signIn(page, USERS.alice);
    const tokens = await exchangeCode(provider, { ...loopback, clientId: APP_CLIENT, redirectUri: appRedirect(), callbackUrl: await done, pkce });
    expect(tokens.accessToken).toBeTruthy();

    const settings = await loadRealmSettings({ ...loopback, issuer: issuer('rice-full') });
    if (!settings.accountUrl) throw new Error('realm info has no account service');
    const account = createAccountClient({ accountUrl: settings.accountUrl, getToken: () => tokens.accessToken });
    const profile = await account.getProfile();
    expect(profile.fields.map((field) => field.name)).toEqual(expect.arrayContaining(['username', 'email', 'firstName', 'lastName', 'department', 'phone']));
    expect(profile.fields.find((field) => field.name === 'department')).toMatchObject({ input: 'select', required: true, group: { name: 'work', header: 'Work details' } });
    expect(profile.fields.find((field) => field.name === 'phone')?.constraints.pattern).toBeTruthy();
    expect(profile.values.department).toEqual(['engineering']);

    await expect(account.updateProfile({ ...profile.values, phone: ['call me'] })).rejects.toMatchObject({
      code: 'account-invalid',
      fieldErrors: [expect.objectContaining({ field: 'phone' })],
    });
    await account.updateProfile({ ...profile.values, phone: ['+49 30 7654321'] });
    expect((await account.getProfile()).values.phone).toEqual(['+49 30 7654321']);
    expect(await account.linkedAccounts()).toEqual(expect.arrayContaining([expect.objectContaining({ alias: 'upstream', connected: false })]));
  });

  test('an app-initiated action opens the update password page with Cancel', async ({ page }) => {
    const first = callback(page);
    await openLogin(page, 'rice-full');
    await signIn(page, USERS.alice);
    await first;
    await openLogin(page, 'rice-full', { kind: 'action', action: 'UPDATE_PASSWORD' });
    await expectPage(page, 'login-update-password.ftl');
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeVisible();
  });
});
