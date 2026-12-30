# Authentication UI: Keycloak login theme and in-app screens

Owner decision of 2026-11-30: complete, realm-config-driven Keycloak authentication UI in two forms that share one set of
presentational components.

- **A. Keycloak login theme** (`apps/keycloak-theme`): Keycloak renders every login page through rice-ui web components,
  driven by the page context Keycloak hands the theme (Keycloakify's `kcContext`).
- **B. In-app screens** (web, Tauri, Expo): read the realm settings at runtime and show or hide the same parts, then run the
  authorization code flow with PKCE. Every step that takes a credential redirects to the theme of A.

## Shared session storage

Before saving a refresh result, the session reads the store again. If the original credential was cleared or
replaced, the window drops the result and disconnects from that sign-in. The check and write are separate.
Another process can still change the store between them. The adapter cannot detect a change back to the same
value or notify other windows of sign-out. Two windows of one person that refresh at the same moment look like a
replacement too: the slower one disconnects and has to sign in or load the page again. Coordinate access across processes when those guarantees are needed.

## Adopted libraries

| Library | Version | License | Use |
| --- | --- | --- | --- |
| [Keycloakify](https://www.npmjs.com/package/keycloakify) | 11.16.4 | MIT | Theme build (Vite plugin, `keycloakify build`), `kcContext` typings per page, i18n (`i18nBuilder`), the WebAuthn and passkey page scripts. Builds two jars: Keycloak 22 to 25, and 11 to 21 plus 26 and later. Its jar step needs Apache Maven (`mise exec maven@3.9.11 --`); the Vite build does not. |
| oauth4webapi (already in core) | 3.8.8 | MIT | Discovery, PKCE, code exchange (`@moabualruz/rice-ui-core/oidc`). |
| expo-auth-session (template) | 57.0.14 | MIT | Native authorization request (`templates/expo-app/auth.ts`). |

A homegrown FreeMarker pipeline was not built: Keycloakify already maps all 38 login pages, ships typings checked against
Keycloak's own page list and keeps up with Keycloak releases. The account console stays Keycloak's own (see Open
decisions); profile editing for apps is covered by the embedded profile flow below.

## What a realm exposes without signing in

Measured against Keycloak 26.8.2 (two realms that differ by one setting each, diffed):

| Source | Anonymous | Holds |
| --- | --- | --- |
| `/realms/{realm}/.well-known/openid-configuration` | yes | endpoints, PKCE methods; `prompt_values_supported` contains `create` exactly when registration is allowed. No `ui_locales_supported`. |
| `/realms/{realm}` (public realm info) | yes | realm name, public key, token and account service URLs. No login settings. |
| `/admin/realms/{realm}` and `/identity-provider/instances` | no (401) | every other flag: remember me, reset password, email as username, login with email, locales, password policy, identity providers. |
| Account REST `/realms/{realm}/account?userProfileMetadata=true` | token with the `account` audience and `manage-account` | the declarative user profile, same attribute shape as the theme context. |

So B states registration from discovery and reads the rest from an optional **product projection**
(`PublicLoginSettings`): the product backend reads the admin API with a service account (view-realm,
view-identity-providers), passes the result through `projectPublicLoginSettings` (an allow-list: flags, display name,
locales, enabled and visible providers, password policy hints) and serves it anonymously. A setting no source states is
`undefined`, and every screen hides that part: the hosted page still offers it after the redirect.

## Embedded versus redirect

The line: **an app never collects a credential**. No direct grant (it is removed by OAuth 2.1 and skips MFA, brute force
detection and required actions) and no posting to Keycloak's `login-actions` from the app. The table is
`AUTH_FLOWS` in `@moabualruz/rice-ui-core/auth`; the tests hold both in step.

| Flow | Mode | How | Why |
| --- | --- | --- | --- |
| Sign-in entry | embedded | In-app screen from the realm settings: sign-in, register, reset and provider buttons, locale | Collects no credential; every button starts an authorization request |
| Password sign-in | redirect | Code with PKCE; an optional identifier becomes `login_hint` | An in-app password needs the direct grant |
| Register | redirect | `prompt=create` (Keycloak 26.1 and later; earlier versions the `registrations` endpoint) | The realm flow runs profile validation, terms, captcha, email verification |
| Reset password | redirect | `/protocol/openid-connect/forgot-credentials` with the same parameters | An email link flow owned by Keycloak |
| Identity provider | redirect | `kc_idp_hint=<alias>` | Brokered login, first-broker-login review and linking |
| Locale | embedded | `ui_locales` on every request; the theme switches with `kc_locale` | A preference |
| OTP (login, setup, reset) | redirect | Theme pages | Codes and secrets are credentials |
| WebAuthn and passkeys | redirect | Theme pages | A passkey is bound to the Keycloak origin (relying party) |
| Recovery codes | redirect | Theme pages | Credentials |
| Required actions | redirect | Keycloak runs them; an app starts one with `kc_action` | They hold the session |
| Update password | redirect | `kc_action=UPDATE_PASSWORD` | No Account REST password change |
| Update email | redirect | `kc_action=UPDATE_EMAIL` when verified changes are on, else the embedded profile | A verified change sends a Keycloak link |
| Verify email, terms, select authenticator, IdP link | redirect | Theme pages | Steps of the flow |
| Profile | embedded | Account REST GET and POST with the token | Authenticated, validated by the same user profile |
| Linked accounts | embedded (list) | Account REST `linked-accounts`; linking redirects with `kc_action=idp_link:<alias>` | Listing needs only the token |
| Sign out | embedded | Clear the local session; end the Keycloak session at `end_session_endpoint` | No credential |

In both app templates, sign-out cancels pending account actions locally. A replacement session loads its own profile.
A save from an earlier session cannot change the current message or field errors.
Both templates clear the last save result on edit, show the saving status during each request and announce the result
in the same `AuthLayout` region. A result for values edited during the request is discarded. Rendering the same
message again without a change does not repeat it.

On the web, a rejected `UserProfileForm` submission announces the validation messages and focuses the first invalid
control, including a choice input or select button. Removing a value focuses the input in its place or the previous
input when the last value was removed.

## Pieces

Core, `@moabualruz/rice-ui-core/auth` (headless, no Keycloakify import):

- `loadRealmSettings`, `useRealmSettings`, `combineRealmSettings`, `parsePublicLoginSettings`, `projectPublicLoginSettings`,
  `parsePasswordPolicy`: the settings model. Passing `null` to `useRealmSettings` stops loading and clears the settings and error.
- `normalizeUserProfile`, `profileSections`, `validateProfileField`, `passwordPolicyChecks`: one user profile model and one
  validator set for the theme context and the Account REST metadata.
- `keycloakRequest` (endpoint and parameters per intent, for `buildAuthorizeUrl` or expo-auth-session), `signInEntryView`,
  `keycloakText` (realm HTML to plain text), `createAccountClient` (profile and linked accounts).

Components, one contract each in `packages/core/src/contracts` (`docs/STANDARD.md`):

| Component | Web | Native | Used by |
| --- | --- | --- | --- |
| AuthLayout | yes | yes | every theme page, app entry and profile |
| LoginForm | yes | yes | login, username, password pages; app entry (identifier only) |
| IdentityProviderList | yes | yes | login pages; app entry (`kc_idp_hint`) |
| LocaleSwitcher | yes | yes | every theme page; app entry (`ui_locales`) |
| UserProfileForm | yes | yes | register, update profile, IdP review; app profile |
| AuthNotice | yes | yes | info, error, terms, verify email, logout confirm, expired, IdP link, delete confirm, grant, WebAuthn |
| PasswordUpdateForm | yes | unavailable: redirect with `kc_action=UPDATE_PASSWORD` | update password, reset |
| AuthCodeForm | yes | unavailable: theme only | OTP login, recovery code input, device code, reset OTP |
| OtpSetup | yes | unavailable: `kc_action=CONFIGURE_TOTP` | OTP setup |
| RecoveryCodes | yes | unavailable: `kc_action=CONFIGURE_RECOVERY_AUTHN_CODES` | recovery code setup |
| AuthenticatorList | yes | unavailable: theme only | select authenticator |

Submission: the theme posts real HTML forms to the URL in the page context with Keycloak's field names
(`AuthFormTarget`); an app passes `onSubmit` or `onPress`. External text (realm display names, messages, terms) is plain
text through `keycloakText`; no component renders markup.

The theme app (`apps/keycloak-theme`, private) maps each `kcContext` page to these components and Keycloak's message
bundles to their `labels`; the page compositions stay unexported.

## Building and deploying the theme

1. `npm run build -w @moabualruz/rice-ui-keycloak-theme` builds the Vite bundle; `mise exec maven@3.9.11 -- npm run build-keycloak-theme -w @moabualruz/rice-ui-keycloak-theme`
   also packs `apps/keycloak-theme/dist_keycloak/keycloak-theme-for-kc-all-other-versions.jar` (Keycloak 26 and later, and 11 to 21) and
   `keycloak-theme-for-kc-22-to-25.jar`.
2. Copy the jar for your Keycloak version into `/opt/keycloak/providers/` (run `kc.sh build` for an optimized image).
3. Pick the login theme per realm: `rice` (observatory), `rice-atelier` or `rice-terminal`. Light or dark follows the browser.
4. Everything the page shows follows the realm settings; there is no theme configuration beyond the theme name.

The page roots carry `data-kc-page` (the Keycloak template name) for tests and product styling hooks.

## Verification

- Unit: core models (`packages/core/src/auth*.test.ts`), components (web jsdom with axe, native RNTL), the `kcContext`
  adapters against Keycloakify's mocks.
- Real Keycloak: an opt-in script (outside `npm run gate`) starts a disposable Keycloak container, builds and mounts the
  theme jar, creates realms that toggle each setting, and runs Playwright over the theme and the in-app entry. It fails
  closed when the container runtime is missing. `RICE_KEYCLOAK_SSH=<host>` runs the container on another host through an ssh
  tunnel.
- Result, 2026-12-02 on this MacBook (Docker Desktop): Keycloak 26.8.2 27 passed and Keycloak 25.0.6 27 passed, run in
  parallel (`apps/keycloak-theme/e2e`). Version differences the suite and the product handle: Keycloak 25 has no
  `prompt=create` (registration goes to the `registrations` endpoint and discovery states nothing, so the app hides
  Register unless the product projection states it), no password policy in the page context (no policy hints), and
  keeps the hide-on-login flag of an identity provider as `config.hideOnLoginPage`. The run found and fixed two
  product defects: the user profile `locale` attribute showed as a text field (now hidden and set to the page language),
  and a Keycloak 25 provider hidden on the login page was still listed by `projectPublicLoginSettings`.

## Open decisions

- In-app credential entry (a password field inside the app) is not offered: it needs the direct grant. Owner decision if
  ever wanted.
- Account console: Keycloak's own (Keycloakify `accountThemeImplementation: none`); B covers profile editing.
- The product projection endpoint is the product's: rice-ui ships the projection function, not a service.
