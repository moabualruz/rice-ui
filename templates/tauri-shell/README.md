# Product desktop shell

Copy this directory into your product with the Rice UI vendoring tool and retain its template lock.
It is standalone: npm packages are exact pins, Rust has its own workspace, and no checkout paths or
workspace packages are used. Rice UI packages use the exact release pins in `package.json`.
Do not substitute another version, `latest`, a workspace link or a prerelease to make installation pass.

## Configure and build

Use Node 24, npm 11+, Rust 1.90+ and the Tauri prerequisites for your OS. Once the pinned release is published,
use your authenticated private npm registry or the same verified private Release tarballs. Keep npm
credentials in user configuration or process input, never this directory. Generate and retain the
product's `package-lock.json` before release builds and retain the supplied `src-tauri/Cargo.lock`
from the tested standalone consumer. Use `npm ci` and locked Cargo builds afterward. The Rust lock
retains the tested dependency graph when upstream versions are yanked; update it deliberately when
changing Rust dependencies. No npm lockfile is fabricated against an unpublished package wave.

Replace these maintained placeholders:

- `product.config.json`: product name, HTTPS server URL, OIDC issuer, exact authorization and token
  endpoints, the public desktop client ID and, optionally, `oidc.loginSettingsUrl` (see Sign-in screens).
  Server access and OIDC are disabled initially.
- `src-tauri/tauri.conf.json`: product name, window title, reverse-domain identifier and version.
  The identifier scopes the OS credential store; do not change it after deployment without migration.
- `package.json`, `src-tauri/Cargo.toml` and `index.html`: product package names, versions and title.

Run `npm test`, `npm run typecheck` and `npm run build`. The Vite build uses a relative base, hashed
asset names, external JS and extracted CSS. It imports published `rice-ui-web/stylex.css` and the
bundled token themes/fonts; no consumer StyleX transform, CDN, inline script or runtime font service
is needed. The build can also be embedded by a product server. There is no permissive development
CSP or remote dev server in this template.

Native outputs: `npm run desktop:binary` (no bundle), `npm run desktop:macos` (ad-hoc signed `.app`,
`signingIdentity: "-"`), `npm run desktop:linux` (AppImage), or `npm run desktop:windows` (unsigned NSIS).
The generic SVG and generated PNG/ICO/ICNS in `src-tauri/icons/` satisfy Tauri's compile-time icon
requirement. Replace them with product icons before installer qualification. Prefer local/self-hosted builds; hosted macOS
and Windows quota multipliers are 10x and 2x. Ad-hoc signing is not notarization; a quarantined macOS
download may need explicit operator approval in Gatekeeper. Windows has no certificate configured.

## Auth and network boundary

Nothing connects or opens a browser at startup. To enable sign-in, replace all placeholders, set
both enabled flags and add only the exact product/discovery/token (and login settings) origins to `connect-src` in the
Tauri CSP. Never add a wildcard, `unsafe-inline`, `unsafe-eval` or a generic shell/opener permission.
The shipped CSP permits local assets and Tauri IPC only. The capability grants just three session
store commands and the owned OIDC command to the local main window, not remote pages.

Register the public OIDC client for code + S256 PKCE and the loopback callback path `/callback` on
`127.0.0.1`, accepting the ephemeral port selected by the native listener. The frontend starts with
`http://127.0.0.1:0/callback`; the command substitutes its owned port and returns that exact redirect
URI for exchange. It binds the configured HTTPS authorization endpoint before opening the system
browser. State, nonce, PKCE and callback validation use the core helpers. The native flow retains
its 120-second total limit, 5-second request limits, 8192-byte request cap and sanitized errors.
Discovery/exchange fetches use a 15-second deadline, configured origins only and reject redirects.
Production HTTP issuers are not supported by this template.

### Sign-in screens

The app never collects a credential (rice-ui `docs/auth.md`). `src/App.tsx` embeds only what needs none and sends
every step that does to Keycloak in the system browser through `signIn(intent, locale)` in `src/auth.ts`.

| Part | Mode | How |
| --- | --- | --- |
| Sign-in entry | embedded | `useRealmSettings` then `signInEntryView`: realm name, language, Sign in, Create an account, Forgot password and provider buttons, each shown only when a source states it |
| Sign in | redirect | `signIn()` |
| Create an account | redirect | `signIn({ kind: 'register' })`, sent as `prompt=create` (Keycloak 26.1 and later; earlier versions open the `registrations` endpoint) |
| Forgot password | redirect | `signIn({ kind: 'reset-password' })` opens the realm's `forgot-credentials` endpoint |
| Identity provider | redirect | `signIn({ kind: 'identity-provider', alias })`, sent as `kc_idp_hint` |
| Language | embedded | The chosen tag goes out as `ui_locales` on every request |
| Profile | embedded | Account REST API with the access token (`createAccountClient`) and `UserProfileForm`; Keycloak's field errors show at their fields as message keys |
| Change password | redirect | `signIn({ kind: 'action', action: 'UPDATE_PASSWORD' })`, sent as `kc_action` |
| Sign out | embedded | Clears the local credential; the Keycloak browser session stays until it ends there |

Sign-out cancels pending account actions locally. A replacement session loads its own profile.
A save from an earlier session cannot change the current message or field errors.
Editing clears the last save result. Each save shows progress before its result, even on a retry.
Editing during a save prevents its result from appearing against the new values.

`keycloakRequest` (core `/auth`) gives the endpoint and extra parameters of each intent; `buildAuthorizeUrl` refuses an
extra parameter that would replace a protocol parameter. The reset endpoint must stay on the configured authorization
origin, so must a registration endpoint, and the native command opens only the configured authorization endpoint or, when its path ends in
`/protocol/openid-connect/auth`, the siblings `/protocol/openid-connect/forgot-credentials` and `registrations`. The realm settings loader
and the Account client use the same bounded fetch as discovery, and the account URL from the realm info is used only
on the issuer origin. When the realm cannot be read, the screen says so with the error code and Sign in still works:
the hosted page offers every part the screen hides.

Keycloak client settings for this app:

1. A public client (client authentication off) with only the standard flow, PKCE method `S256`, the issuer
   `https://<host>/realms/<realm>` and its exact `.../protocol/openid-connect/auth` and `.../token` endpoints in
   `product.config.json`.
2. The valid redirect URI `http://127.0.0.1/callback` (Keycloak accepts any loopback port for it).
3. For the profile screen, the access token needs the `account` audience and the `manage-account` role. The realm's
   default roles grant both through the `roles` client scope; a user created without the default roles gets
   `account-unauthorized` or `account-forbidden`.
4. Web origins: the webview calls the realm info and the Account API across origins, so add the webview origin
   (`tauri://localhost` on macOS and Linux, `http://tauri.localhost` on Windows) to the client's web origins.
5. Registration shows only when the realm allows it: the discovery document lists `create` in
   `prompt_values_supported` (Keycloak 26.1 and later).

Every other part (Forgot password, providers, languages, display name) stays hidden unless the product serves a
projection of its realm settings. The product backend reads the admin API with a service account (view-realm,
view-identity-providers), passes the realm and identity provider representations through `projectPublicLoginSettings`
(core `/auth`, an allow-list with nothing secret in it) and serves the result anonymously as JSON. Set its HTTPS URL as
the optional `oidc.loginSettingsUrl` in `product.config.json` (unset by default) and add its origin to `connect-src`
when it differs from the others; the template test then expects it there.

ID-token claims are trusted only as the response to the direct HTTPS token exchange with the
configured issuer's token endpoint, bound to the authorization code, PKCE, state and nonce. The
client validates expected issuer, audience, expiry and nonce but does not fetch JWKS or verify the
ID-token signature. Decoded claims are for display/session presentation, not permission or role
decisions. The product server must independently authenticate the access token and authorize every
protected operation; never authorize a request from a displayed ID-token claim.

`src/auth.ts` exports the core session wired to the copied UI13 OS store: macOS Keychain, Windows
Credential Manager, and Linux Secret Service (a 5-second bounded D-Bus operation). Linux needs an
available unlocked Secret Service; failures remain closed, with no file or web-storage fallback.
The template saves only the access token, never logs it, and clears it on sign-out. Refresh,
revocation responses, product API types, data loading and error rendering belong to your product.
No session credential, product data or identity-provider response is rendered by the placeholder home.

## Explicit updates only

Updater support is configuration-only and disabled: the optional Cargo feature is off, no updater
plugin is registered, no updater webview capability exists, and `createUpdaterArtifacts` is false.
There is no startup check or automatic download/install, including with `--features updater`.

Set `plugins.updater.pubkey` to the release operator's public minisign key and replace its HTTPS
endpoint with your private GitHub Release manifest asset API URL. Never set insecure transport.
Private asset access needs scoped runtime authorization supplied in memory by your product's owned
updater command, including `Accept: application/octet-stream`; no token goes in a URL or checked-in
config. Release templates own manifest generation, payload signing and integrity/rollback proofs.

A product enabling updates must register the plugin only for an explicit update action, show the
offered version and an install confirmation, and install only after affirmative consent. Decline
must leave the installed app unchanged. Do not expose a silent installation command or webview
updater permissions. Public key and endpoint configuration alone never enables updates.

## Dependencies

Direct dependencies use Apache-2.0 or MIT: Rice UI, React, Tauri and its plugins, keyring,
oo7, zbus, the Apple security/core-foundation crates, Tokio, serde, serde_json, Vite, TypeScript and React type definitions.
Linux exact-pins oo7's unstable D-Bus API; upgrade only after its fake-provider and private
Secret Service interoperability proofs pass. Store mutations dismiss returned prompt objects
without invoking them; macOS operations disable interaction and reject locked keychains. Generate the
product's dependency lockfiles and SBOM/license inventory with release tooling; this template does
not certify a resolved transitive graph or native build.
