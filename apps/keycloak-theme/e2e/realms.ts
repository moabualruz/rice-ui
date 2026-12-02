import { randomBytes } from 'node:crypto';
import type { AdminClient } from './keycloak.ts';

// Realms that differ by the settings the UI reads (docs/auth.md), so each test shows a part appearing or disappearing.
//   rice-min    every login option off: no registration, reset, remember me, locales or providers.
//   rice-full   registration, reset, remember me, three locales, a password policy, a custom user profile with a group,
//               a visible and a hidden identity provider (brokering to rice-min), and users with required actions.
//   rice-email  registration with email as username.
//   rice-split  the username form and the password form as two steps.

export const APP_CLIENT = 'rice-app';
/** The app callback: a small local page the global setup serves on a free port for the length of the run. */
export const appRedirect = (): string => {
  const value = process.env.RICE_APP_REDIRECT;
  if (!value) throw new Error('keycloak-proof: the global setup did not start the callback page');
  return value;
};
export const PASSWORD = 'Proof-pass-2468';
export const FULL_POLICY = 'length(10) and digits(1) and upperCase(1) and notUsername(undefined)';

export const USERS = {
  alice: 'alice',
  otp: 'otp-user',
  password: 'pw-user',
  terms: 'terms-user',
  recovery: 'rc-user',
  profile: 'profile-user',
  upstream: 'up-user',
} as const;

const appClient = () => ({
  clientId: APP_CLIENT,
  publicClient: true,
  standardFlowEnabled: true,
  redirectUris: [appRedirect()],
  webOrigins: ['+'],
  attributes: { 'pkce.code.challenge.method': 'S256', 'post.logout.redirect.uris': '+' },
});

async function user(admin: AdminClient, realm: string, username: string, extra: Record<string, unknown> = {}) {
  await admin.call('POST', `/${realm}/users`, {
    username,
    enabled: true,
    email: `${username}@example.test`,
    emailVerified: true,
    firstName: 'Proof',
    lastName: 'User',
    credentials: [{ type: 'password', value: PASSWORD, temporary: false }],
    ...extra,
  });
}

async function realm(admin: AdminClient, representation: Record<string, unknown>) {
  await admin.call('POST', '', { enabled: true, loginTheme: 'rice', clients: [appClient()], ...representation });
}

export async function seedRealms(admin: AdminClient, baseUrl: string, version: string) {
  // Keycloak 25 refuses representation fields it does not know (hideOnLogin is 26 and later).
  const modern = Number(version.split('.')[0]) >= 26;
  const brokerSecret = randomBytes(18).toString('base64url');

  await realm(admin, {
    realm: 'rice-min',
    clients: [
      appClient(),
      { clientId: 'broker', publicClient: false, secret: brokerSecret, standardFlowEnabled: true, redirectUris: [`${baseUrl}/realms/rice-full/broker/upstream/endpoint`] },
    ],
  });
  await user(admin, 'rice-min', USERS.alice);
  await user(admin, 'rice-min', USERS.upstream);

  await realm(admin, {
    realm: 'rice-full',
    displayName: 'Rice Full',
    registrationAllowed: true,
    resetPasswordAllowed: true,
    rememberMe: true,
    loginWithEmailAllowed: true,
    internationalizationEnabled: true,
    supportedLocales: ['en', 'de', 'ar'],
    defaultLocale: 'en',
    passwordPolicy: FULL_POLICY,
    identityProviders: [
      {
        alias: 'upstream',
        displayName: 'Upstream SSO',
        providerId: 'oidc',
        enabled: true,
        trustEmail: true,
        config: {
          authorizationUrl: `${baseUrl}/realms/rice-min/protocol/openid-connect/auth`,
          // The token request is server to server, inside the container, so it uses Keycloak's own port.
          tokenUrl: 'http://localhost:8080/realms/rice-min/protocol/openid-connect/token',
          clientId: 'broker',
          clientSecret: brokerSecret,
          clientAuthMethod: 'client_secret_post',
          defaultScope: 'openid profile email',
          syncMode: 'IMPORT',
          pkceEnabled: 'true',
          pkceMethod: 'S256',
        },
      },
      {
        alias: 'hidden-idp',
        displayName: 'Hidden SSO',
        providerId: 'oidc',
        enabled: true,
        ...(modern ? { hideOnLogin: true } : {}),
        // Keycloak 25 reads the flag from the config.
        config: { hideOnLoginPage: 'true', authorizationUrl: `${baseUrl}/x`, tokenUrl: `${baseUrl}/x`, clientId: 'x', clientSecret: 'x', clientAuthMethod: 'client_secret_post' },
      },
    ],
  });
  const profile = await admin.call<{ attributes: Record<string, unknown>[]; groups?: Record<string, unknown>[] }>('GET', '/rice-full/users/profile');
  const permissions = { view: ['admin', 'user'], edit: ['admin', 'user'] };
  profile.groups = [...(profile.groups ?? []), { name: 'work', displayHeader: 'Work details', displayDescription: 'How colleagues reach you' }];
  profile.attributes.push(
    {
      name: 'department',
      displayName: 'Department',
      permissions,
      required: { roles: ['user'] },
      validations: { options: { options: ['engineering', 'sales', 'support'] } },
      annotations: { inputType: 'select' },
      group: 'work',
    },
    {
      name: 'phone',
      displayName: 'Phone number',
      permissions,
      validations: { pattern: { pattern: '^\\+?[0-9 ]{6,20}$', 'error-message': 'Use digits and an optional leading plus' } },
      annotations: { inputType: 'html5-tel', inputHelperTextBefore: 'Include the country code' },
      group: 'work',
    },
  );
  await admin.call('PUT', '/rice-full/users/profile', profile);
  await admin.call('PUT', '/rice-full/authentication/required-actions/TERMS_AND_CONDITIONS', {
    alias: 'TERMS_AND_CONDITIONS',
    name: 'Terms and Conditions',
    providerId: 'TERMS_AND_CONDITIONS',
    enabled: true,
    defaultAction: false,
    priority: 20,
    config: {},
  });
  const work = { department: ['engineering'] };
  await user(admin, 'rice-full', USERS.alice, { attributes: work });
  await user(admin, 'rice-full', USERS.otp, { attributes: work, requiredActions: ['CONFIGURE_TOTP'] });
  await user(admin, 'rice-full', USERS.password, { attributes: work, requiredActions: ['UPDATE_PASSWORD'] });
  await user(admin, 'rice-full', USERS.terms, { attributes: work, requiredActions: ['TERMS_AND_CONDITIONS'] });
  await user(admin, 'rice-full', USERS.recovery, { attributes: work, requiredActions: ['CONFIGURE_RECOVERY_AUTHN_CODES'] });
  await user(admin, 'rice-full', USERS.profile, { requiredActions: ['UPDATE_PROFILE'] });

  await realm(admin, { realm: 'rice-email', registrationAllowed: true, registrationEmailAsUsername: true, loginWithEmailAllowed: true });

  await realm(admin, { realm: 'rice-split' });
  await admin.call('POST', '/rice-split/authentication/flows/browser/copy', { newName: 'split browser' });
  const executions = await admin.call<{ id: string; providerId?: string; displayName: string; level: number }[]>(
    'GET',
    `/rice-split/authentication/flows/${encodeURIComponent('split browser')}/executions`,
  );
  const form = executions.find((execution) => execution.providerId === 'auth-username-password-form');
  if (!form) throw new Error('keycloak-proof: the browser flow has no username password form');
  const forms = executions.find((execution) => execution.level === form.level - 1 && execution.displayName.toLowerCase().includes('forms'));
  if (!forms) throw new Error('keycloak-proof: the browser flow has no forms subflow');
  await admin.call('DELETE', `/rice-split/authentication/executions/${form.id}`);
  const subflow = `${encodeURIComponent(forms.displayName)}`;
  for (const provider of ['auth-username-form', 'auth-password-form']) {
    await admin.call('POST', `/rice-split/authentication/flows/${subflow}/executions/execution`, { provider });
  }
  const updated = await admin.call<{ id: string; providerId?: string; requirement: string; level: number; index: number }[]>(
    'GET',
    `/rice-split/authentication/flows/${encodeURIComponent('split browser')}/executions`,
  );
  for (const execution of updated.filter((e) => e.providerId === 'auth-username-form' || e.providerId === 'auth-password-form')) {
    await admin.call('PUT', `/rice-split/authentication/flows/${encodeURIComponent('split browser')}/executions`, { ...execution, requirement: 'REQUIRED' });
  }
  // The new executions land after the conditional OTP subflow; move both to the top of the forms subflow.
  for (const id of updated
    .filter((e) => e.providerId === 'auth-password-form' || e.providerId === 'auth-username-form')
    .map((e) => e.id)
    .reverse()) {
    for (let step = 0; step < 4; step++) await admin.call('POST', `/rice-split/authentication/executions/${id}/raise-priority`).catch(() => undefined);
  }
  const split = await admin.call<Record<string, unknown>>('GET', '/rice-split');
  await admin.call('PUT', '/rice-split', { ...split, browserFlow: 'split browser' });
  await user(admin, 'rice-split', USERS.alice);
}
