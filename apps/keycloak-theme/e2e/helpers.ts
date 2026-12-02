import AxeBuilder from '@axe-core/playwright';
import { type KeycloakIntent, keycloakRequest, withAuthorizationEndpoint } from '@moabualruz/rice-ui-core/auth';
import { buildAuthorizeUrl, createPkce, discoverOidc, type OidcProvider, type Pkce } from '@moabualruz/rice-ui-core/oidc';
import { expect, type Page } from '@playwright/test';
import { adminClient } from './keycloak.ts';
import { APP_CLIENT, appRedirect, PASSWORD } from './realms.ts';

export const base = () => {
  const url = process.env.RICE_KC_URL;
  if (!url) throw new Error('keycloak-proof: the global setup did not start Keycloak');
  return url;
};
export const issuer = (realm: string) => `${base()}/realms/${realm}`;
export const admin = () => adminClient(base(), process.env.RICE_KC_ADMIN ?? '');
export const loopback = { allowLoopbackHttp: true } as const;

/** The Keycloak version under test (global setup), as [major, minor]. */
export const keycloakVersion = (): [number, number] => {
  const [major = 0, minor = 0] = (process.env.RICE_KC_VERSION ?? '0.0').split('.').map(Number);
  return [major, minor];
};
/** prompt=create and its discovery entry arrived in Keycloak 26.1. */
export const promptCreate = () => {
  const [major, minor] = keycloakVersion();
  return major > 26 || (major === 26 && minor >= 1);
};
/** The page context carries the password policy from Keycloak 26. */
export const policyInContext = () => keycloakVersion()[0] >= 26;

const providers = new Map<string, OidcProvider>();
export async function provider(realm: string): Promise<OidcProvider> {
  const known = providers.get(realm);
  if (known) return known;
  const discovered = await discoverOidc(issuer(realm), loopback);
  providers.set(realm, discovered);
  return discovered;
}

/** The authorization URL an app builds for an intent, with core's keycloakRequest and buildAuthorizeUrl. */
export async function authorizeUrl(realm: string, intent: KeycloakIntent = { kind: 'sign-in' }, locale?: string): Promise<{ url: string; pkce: Pkce; provider: OidcProvider }> {
  const discovered = await provider(realm);
  const pkce = await createPkce();
  const request = keycloakRequest(discovered, intent, locale ? { locale } : {});
  const url = buildAuthorizeUrl(withAuthorizationEndpoint(discovered, request.authorizationEndpoint), {
    ...loopback,
    clientId: APP_CLIENT,
    redirectUri: appRedirect(),
    pkce,
    scopes: ['profile', 'email'],
    extraParams: request.extraParams,
  });
  return { url, pkce, provider: discovered };
}

/**
 * Resolves with the app callback URL. Keycloak reaches it through a redirect, which page.route does not intercept, so
 * the request event is read; the global setup serves the page itself so the navigation completes.
 */
export function callback(page: Page): Promise<string> {
  return page
    .waitForRequest((request) => request.url().startsWith(appRedirect()), { timeout: 60_000 })
    .then(async (request) => {
      await page.waitForURL((url) => url.href.startsWith(appRedirect()));
      return request.url();
    });
}

export async function openLogin(page: Page, realm: string, intent?: KeycloakIntent, locale?: string) {
  const request = await authorizeUrl(realm, intent, locale);
  await page.goto(request.url);
  return request;
}

export async function signIn(page: Page, username: string, password = PASSWORD) {
  await page
    .getByRole('textbox', { name: /username|email/i })
    .first()
    .fill(username);
  await page
    .getByLabel(/^password/i)
    .first()
    .fill(password);
  await page.getByRole('button', { name: /^sign in$/i }).click();
}

/** axe over the rendered page (WCAG 2.2 A and AA), with no violations allowed. */
export async function expectAccessible(page: Page) {
  const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze();
  expect(result.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
}

/** The page template Keycloak rendered, from the theme root's data attribute. */
export async function expectPage(page: Page, pageId: string) {
  await expect(page.locator(`[data-kc-page="${pageId}"]`)).toBeVisible();
}
