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
| `EXPO_PUBLIC_PRODUCT_ISSUER` | Exact HTTPS issuer without a trailing slash |
| `EXPO_PUBLIC_PRODUCT_SERVER_URL` | Product's HTTPS API base URL |
| `EXPO_PUBLIC_PRODUCT_SCHEME` | Unique lowercase custom scheme, default `riceproduct` |

Defaults use reserved `example.com` HTTPS hosts, not the proof server or real credentials. Configuration rejects HTTP and embedded credentials. Register the exact callback URI returned by `AuthSession.makeRedirectUri({ scheme, path: 'callback' })` with your provider. Rebuild after changing the scheme; use a native app build, not Expo Go, for this custom callback.

## Product wiring

`App.tsx` supplies safe areas, the shared `ThemeProvider`, theme/mode controls and `AuthScreen`. Replace the home copy with product UI. `auth.ts` connects `createExpoTokenStore(SecureStore, key)` to a core `Session`, authorization code with S256 PKCE, state comparison, callback matching and fresh OIDC nonce/issuer/audience/expiry checks. Tokens and provider error text are never rendered or logged; access tokens are stored only through SecureStore. Refresh tokens are not retained. Sign out clears local storage; it does not revoke the provider's browser session.

`jwt-decode` parses claims, not signatures. ID tokens are accepted only from the provider's HTTPS token exchange, never the redirect. Qualify the provider's discovery/token endpoint trust and any required JWKS verification in the product before claiming authentication support. No automatic persisted session restoration is provided: each app launch clears stale storage, and sign-in is required again. Product-owned refresh, expiry/revocation restoration and provider logout remain product work.

Pass the exported `session` and `product.serverUrl` to `createProductClient<ProductPaths>()` in the product. Generate `ProductPaths` there; this shell contains no product API schema or probe endpoints.

## Local verification

After dependencies are available, `npm run typecheck` checks the product shell. For macOS arm64 with Xcode 27 and CocoaPods:

```sh
npm run ios:sim
xcrun simctl install booted .build/ios-sim/Build/Products/Release-iphonesimulator/RiceProduct.app
maestro test -e APP_ID=com.example.riceproduct .maestro/home.yaml
```

The build command uses only the simulator SDK, Release configuration and disabled code signing. Select/boot an iPhone or iPad simulator explicitly before install; no device provisioning is provided. Keep `plugins/with-ios-scene-lifecycle.js` until the owning rice-ui UIScene removal probe proves a newer Expo prebuild no longer needs it. SecureStore 57.0.4 config excludes encrypted Android storage from backup (`configureAndroidBackup: true`).

The Maestro home smoke checks the themed screen and theme/mode switching without credentials or a running server. Run the same flow on the Android emulator using its product package ID. Authentication requires a separately qualified product provider.

## Android release keystore

Use the **rice-release release10 Expo template** (`templates/expo`, tag `templates-v0.2.0`) for prebuild, Gradle Release APK construction, removal of Expo's debug signing, operator signing, signature verification and update qualification. Vendor its release tooling separately; do not duplicate it here or treat an Expo debug-signed APK as a release.

The operator uses the product's OpenBao reference `<release-secrets-reference>/<product>/android-keystore`. Field names are `keystore-base64`, `key-alias`, `store-password`, `key-password` and `sha256-fingerprint`. Create/custody/rotate it through rice-release's procedures. Deliver credentials by its operator helper and private 0600 temporary files, never command arguments, source or CI variables. CI produces unsigned artifacts; signing is a trusted-host operator step. Keep the same keystore for upgrades and verify with `apksigner verify --print-certs`. No secrets are fetched by this UI template.
