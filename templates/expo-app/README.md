# Expo product shell

Standalone Expo 57.0.27, React 19.2.3 and React Native 0.86.3 for iOS/iPadOS simulators and Android emulators. No EAS, Apple account, OTA updates or signing implementation. Node 24 and npm own this app.

## Adopt

Vendor this directory into the product repository, outside any rice-ui npm workspace. Rice packages use the exact release pins in `package.json`. Install only when that exact release is available, or use its matching offline tarballs. Use your authenticated private registry configuration for `@moabualruz`; never copy a registry credential into this app. After publication, run `npm install` in the standalone directory, commit its generated `package-lock.json`, then use `npm ci`.

For isolated prepublication proof, the integration owner may substitute the three packed tarballs matching the manifest's exact versions in the copied manifest. No workspace symlinks or source aliases: Metro resolves only this app's `node_modules`, with no repository watch folders. This source template intentionally has no dependency lock until those packages exist.

Rename the package, Expo name/slug, bundle identifier and Android package in `package.json` and `app.json`. The Xcode scheme follows the Expo name; set `MOBILE_SCHEME` after renaming. Update the smoke `APP_ID` to the matching identifier.

Set these public build-time values before prebuild and bundling, or change the `app.json` defaults:

| Variable | Meaning |
| --- | --- |
| `EXPO_PUBLIC_PRODUCT_CLIENT_ID` | Product's public OIDC native client ID, never a client secret |
| `EXPO_PUBLIC_PRODUCT_ISSUER` | Exact HTTPS Keycloak realm issuer (`https://host/realms/<realm>`) without a trailing slash |
| `EXPO_PUBLIC_PRODUCT_LOGIN_SETTINGS_URL` | Optional HTTPS URL of the product's public login settings; unset by default |
| `EXPO_PUBLIC_PRODUCT_SERVER_URL` | Product's HTTPS API base URL |
| `EXPO_PUBLIC_PRODUCT_SCHEME` | Unique lowercase custom scheme, default `riceproduct` |

Defaults use reserved `example.com` HTTPS hosts, not the proof server or real credentials. Configuration rejects HTTP and embedded credentials. Register the exact callback URI returned by `AuthSession.makeRedirectUri({ scheme, path: 'callback' })` with your provider. Rebuild after changing the scheme; use a native app build, not Expo Go, for this custom callback.

## Product wiring

`App.tsx` supplies safe areas, the shared `ThemeProvider`, theme/mode controls and `AuthScreen`. Replace the home copy with product UI. `AuthScreen.tsx` is the sign-in and profile screens (see Sign-in screens). `auth.ts` connects `createExpoTokenStore(SecureStore, key)` to a core `Session`, authorization code with S256 PKCE, state comparison, callback matching and fresh OIDC nonce/issuer/audience/expiry checks. Tokens and provider error text are never rendered or logged; access tokens are stored only through SecureStore. Refresh tokens are not retained. Sign out clears local storage; it does not revoke the provider's browser session.

`jwt-decode` parses claims, not signatures. ID tokens are accepted only from the provider's HTTPS token exchange, never the redirect. Qualify the provider's discovery/token endpoint trust and any required JWKS verification in the product before claiming authentication support. No automatic persisted session restoration is provided: each app launch clears stale storage, and sign-in is required again. Product-owned refresh, expiry/revocation restoration and provider logout remain product work.

## Sign-in screens

The app never collects a credential (rice-ui `docs/auth.md`). It embeds only what needs none and sends every step that does to Keycloak in the system browser as an authorization code request with S256 PKCE.

| Part | Mode | How |
| --- | --- | --- |
| Sign-in entry | embedded | `useRealmSettings` then `signInEntryView`: realm name, language, Sign in, Create an account, Forgot password and provider buttons, each shown only when a source states it |
| Sign in | redirect | `signIn()` |
| Create an account | redirect | `signIn({ kind: 'register' })`, sent as `prompt=create` (Keycloak 26.1 and later; earlier versions open the `registrations` endpoint) |
| Forgot password | redirect | `signIn({ kind: 'reset-password' })` opens the realm's `forgot-credentials` endpoint on the checked authorization origin |
| Identity provider | redirect | `signIn({ kind: 'identity-provider', alias })`, sent as `kc_idp_hint` |
| Language | embedded | The chosen tag goes out as `ui_locales` on every request |
| Profile | embedded | Account REST API with the access token (`createAccountClient`) and `UserProfileForm`; Keycloak's field errors show at their fields as message keys |
| Change password | redirect | `signIn({ kind: 'action', action: 'UPDATE_PASSWORD' })`, sent as `kc_action`; the current session stays until the new one is checked, and a cancel keeps it |
| Sign out | embedded | Clears the local session; the Keycloak browser session stays until it ends there |

When a session expires, the sign-in screen replaces the previous message with a request to sign in again.
Sign-out cancels pending account actions locally. A replacement session loads its own profile.
A save from an earlier session cannot change the current message or field errors.
Editing clears the last save result. Each save shows progress before its result, even on a retry.
Editing during a save prevents its result from appearing against the new values.

`keycloakRequest` (core `/auth`) gives the endpoint and extra parameters of each intent. `auth.ts` refuses an intent that would replace a protocol parameter or move the authorization endpoint to another origin, and keeps every check above. The realm settings loader and the Account client use `authFetch`: HTTPS to the issuer origin and the optional login settings origin only, no cookies, 15 seconds at most. React Native's fetch follows redirects itself, so serve both without cross-origin redirects. The account URL from the realm info is used only on the issuer origin. When the realm cannot be read, the screen says so with the error code and Sign in still works: the hosted page offers every part the screen hides.

Keycloak client settings for this app:

1. A public client (client authentication off) with only the standard flow, PKCE method `S256`.
2. The valid redirect URI is the exact callback above (`<scheme>://callback` for a native build).
3. For the profile screen, the access token needs the `account` audience and the `manage-account` role. The realm's default roles grant both through the `roles` client scope; a user created without the default roles gets `account-unauthorized` or `account-forbidden`.
4. Registration shows only when the realm allows it: the discovery document lists `create` in `prompt_values_supported` (Keycloak 26.1 and later).

Every other part (Forgot password, providers, languages, display name) stays hidden unless the product serves a projection of its realm settings. The product backend reads the admin API with a service account (view-realm, view-identity-providers), passes the realm and identity provider representations through `projectPublicLoginSettings` (core `/auth`, an allow-list with nothing secret in it) and serves the result anonymously as JSON at `EXPO_PUBLIC_PRODUCT_LOGIN_SETTINGS_URL`. The endpoint must be HTTPS; it is fetched without credentials.

## Product API

Pass the exported `session` and `product.serverUrl` to `createProductClient<ProductPaths>()` in the product. Generate `ProductPaths` there; this shell contains no product API schema or probe endpoints.

## Local verification

After dependencies are available, `npm run typecheck` checks the product shell. For macOS arm64 with Xcode 27 and CocoaPods:

```sh
npm run ios:sim
xcrun simctl install booted .build/ios-sim/Build/Products/Release-iphonesimulator/RiceProduct.app
maestro test -e APP_ID=com.example.riceproduct .maestro/home.yaml
```

The build command uses only the simulator SDK, Release configuration and disabled code signing. Select/boot an iPhone or iPad simulator explicitly before install; no device provisioning is provided. Keep `plugins/with-ios-scene-lifecycle.js` until the owning rice-ui UIScene removal probe proves a newer Expo prebuild no longer needs it. SecureStore 57.0.4 config excludes encrypted Android storage from backup (`configureAndroidBackup: true`).

The Maestro home smoke checks the themed screen, theme/mode switching and the Sign in button without credentials or a running server (the realm settings then show as unavailable). Run the same flow on the Android emulator using its product package ID. Authentication requires a separately qualified product provider.

## Android release keystore

Use the **rice-release release10 Expo template** (`templates/expo`, tag `templates-v0.2.0`) for prebuild, Gradle Release APK construction, removal of Expo's debug signing, operator signing, signature verification and update qualification. Vendor its release tooling separately; do not duplicate it here or treat an Expo debug-signed APK as a release.

The operator uses the product's OpenBao reference `<release-secrets-reference>/<product>/android-keystore`. Field names are `keystore-base64`, `key-alias`, `store-password`, `key-password` and `sha256-fingerprint`. Create/custody/rotate it through rice-release's procedures. Deliver credentials by its operator helper and private 0600 temporary files, never command arguments, source or CI variables. CI produces unsigned artifacts; signing is a trusted-host operator step. Keep the same keystore for upgrades and verify with `apksigner verify --print-certs`. No secrets are fetched by this UI template.
