# Adopting Rice UI in a product

Rice UI is a set of private, versioned libraries, not a UI service. A product keeps its screens,
dashboards, navigation, vocabulary, generated API types, identity mapping and server policy. It shares
only generic presentation, tokens and headless behavior. This contract applies to web, Go-embedded
web, Tauri and Expo consumers; platform support is component-specific, not a blanket portability claim.

## 1. Select an immutable release and commit the locks

The adoption baseline is [rice-ui-v3.8.0](https://github.com/moabualruz/rice-ui/releases/tag/rice-ui-v3.8.0). A product
on an older version follows the [upgrade guide](upgrade-3.0.0.md). The packages are versioned in lockstep:

```json
{
  "dependencies": {
    "@moabualruz/rice-ui-tokens": "3.8.0",
    "@moabualruz/rice-ui-core": "3.8.0",
    "@moabualruz/rice-ui-web": "3.8.0"
  }
}
```

An Expo product uses `@moabualruz/rice-ui-native: "3.8.0"` instead of web. Install only the platforms
you need, but never mix Rice UI versions. No caret, tilde, `latest`, workspace link, checkout alias or
prerelease in a product release. Below 1.0 a minor release can break; from 1.0 a breaking change needs a
major version. A release candidate is for qualification fixtures, not production adoption.

Use Node 24 and npm for the maintained templates and checks. Commit the standalone product's
`package-lock.json`; generate it with `npm install` for a deliberate dependency change and use `npm ci`
afterward. Commit `src-tauri/Cargo.lock` for a desktop app and use locked Cargo builds. The package
engines' broader runtime range does not qualify every runtime for the template toolchain.

Keep React and react-dom at **19.2.3**, and Expo **57.0.27** with React Native **0.86.3**, until an explicit
SDK upgrade changes the compatibility set. React Native follows the installed Expo SDK, not npm
`latest`. Carry the template's exact FlashList/react-native-svg pins and the root override policy into
the product; confirm one resolved React/React Native copy. [AGENTS.md](../AGENTS.md#pinned-react-and-react-native)
describes `check:pins` and the SDK bump checks.

### Nexus consumption

A product using the private registry sets this nonsecret project `.npmrc` scope mapping:

```ini
@moabualruz:registry=<private npm-group registry>
```

Install through **npm-group**; package publication uses **npm-hosted**, not the group's read endpoint.
The NetBird-only plain HTTP endpoint is not a public registry. Credentials remain in user configuration
or an approved process input/environment, never a product manifest, lock, script, URL or committed
`.npmrc`. These private packages do not exist on public npm.

For an isolated clean-HOME installation, explicitly provide the private scope mapping and approved
user authentication; do not depend on this checkout's or the operator's ambient npm settings. A public
Windows runner must use local workspaces for repository checks or approved release tarballs for a
standalone consumer. It cannot fetch Nexus without NetBird access. A private-registry fixture is a
separate, explicitly NetBird-enabled qualification path.

Preserve the exact private `dist.tarball` URL and `integrity` recorded by Nexus in the product lock.
Do not rewrite private `@moabualruz/*` lock entries to `registry.npmjs.org`, fabricate a registry URL or
remove integrity to make a clean install work. Verify fresh standalone `npm ci` with the intended
registry policy. Public dependency lock normalization must exempt these private entries.

### Offline release tarballs (UIF-7)

The same `.tgz` bytes are assets of the GitHub Release `rice-ui-v3.8.0`. Obtain its
[published SHA256SUMS.txt](https://github.com/moabualruz/rice-ui/releases/download/rice-ui-v3.8.0/SHA256SUMS.txt)
and trusted release receipt for that exact tag, then copy the required assets into the
product's `vendor/rice-ui/3.8.0/`. Offline here means no mandatory homelab Nexus for Rice packages;
third-party dependencies still need their own package cache or approved registry access.

1. Check the tag, package names, versions and SHA256 of every archive against the published receipt.
   SHA256 is exactly 64 lowercase hexadecimal characters. On macOS use `shasum -a 256`; on Linux use
   `sha256sum`. A digest freshly computed from an untrusted download is not its own authenticity proof.
2. Commit a product digest lock (for example `vendor/rice-ui/3.8.0/SHA256SUMS.txt`) containing the
   verified published digest and relative filename for every archive. Retain the trusted release
   reference with it. Never use a mutable branch archive or a newly packed checkout as release bytes.
3. Set each used Rice UI dependency to its exact versioned local `.tgz`, for example
   `file:vendor/rice-ui/3.8.0/moabualruz-rice-ui-core-3.8.0.tgz`. Set matching npm `overrides` for **all**
   Rice UI sibling dependencies to the same archives, so web/native cannot silently fetch a sibling
   from Nexus. Use explicit archive paths, not an order-dependent `npm install vendor/*.tgz` command.
4. Generate and commit `package-lock.json`. It must retain archive paths and npm's SHA512 integrity;
   check installed package versions against the release and digest lock. Re-run archive digest checks
   before every clean install. A `file:` archive is allowed; a `file:` directory, `link:` or workspace
   symlink is not a published-consumer proof.
5. Prove installation outside the rice-ui workspaces, with no source aliases, Metro watch folders,
   checkout lookup paths or sibling-product mounts. Installed Rice packages must be real directories
   under the consumer's own `node_modules`. `.bin` executable links are not workspace package links.

[Publishing](publishing.md) describes pack allow-lists, SHA256/SHA512 receipts, SBOMs, licensing and the
isolated consumers. Its dry-run `.pack` output is not automatically the selected release. A stale
pack of an older version or a frozen proof directory must not be overwritten to qualify a new source wave.

## 2. Vendor application templates, not a runtime shell service

Use the vendoring tool from a source tree verified against the selected release tag. Do not change
an active rice-ui checkout to obtain that tree; use an already verified release source. With the
product parent directory already present, from that release's root:

```sh
bash scripts/vendor-template.sh tauri-shell /canonical/product-parent/desktop
bash scripts/vendor-template.sh expo-app /canonical/product-parent/mobile
bash scripts/vendor-template.sh verify /canonical/product-parent/desktop
bash scripts/vendor-template.sh verify /canonical/product-parent/mobile
```

The destination must not exist. The tool refuses source-contained targets and never overwrites an
existing product. Commit `rice-ui-template.lock`: `formatVersion`, template name, immutable release
`tag`, exact `version` and SHA256 per vendored file. The tool records the version from the template;
it does not authenticate a Git tag, so bind source provenance separately before copying.

Verification detects missing/edited locked files and symlink substitution. It does **not** certify
additional product files, resolved dependencies or native runtime behavior. Keep the copied template
baseline immutable and compose product configuration around it. Renaming or customizing a locked
placeholder intentionally changes the baseline: retain the pristine vendor tree plus a reviewed
product adaptation, or explicitly record and qualify that adaptation instead of pretending the
original vendor verifier still passes. Never regenerate hashes merely to bless an unexplained edit.

The standalone templates intentionally do not fabricate dependency locks. Generate the product's
npm/Cargo locks against the selected published release, verify a fresh isolated install and add the
vendor verifier plus no-workspace-link check to product CI. Use a separate new proof output directory
when running consumers; the fixture runner can replace its own output and must never target frozen
release evidence. See the [Tauri](../templates/tauri-shell/README.md) and
[Expo](../templates/expo-app/README.md) contracts for identifiers, OIDC callbacks and explicit updates.

## 3. Wire themes, typed requests, live data and auth

### Tokens and presentation

Web entrypoints import the external generated CSS once:

```ts
import '@moabualruz/rice-ui-tokens/themes.css';
import '@moabualruz/rice-ui-web/stylex.css';
```

Select `data-theme="observatory|atelier|terminal"` and `data-mode="dark|light"` on the root element.
Use bundled fonts, never a runtime font CDN. For consumer StyleX media queries import compile-time
`bp` from `@moabualruz/rice-ui-web/media.stylex`; it is not a runtime root export. Native uses
`ThemeProvider`/`useTheme` from native and plain token values, never CSS-variable strings. Persist
only theme/mode preferences in per-viewer storage, wrapping browser storage access in try/catch;
credentials are not preferences. Preserve forced colors, reduced motion and larger-text behavior.
[The token contract](../packages/tokens/README.md) owns contrast pairs, theme parity and design-source
handoff. Product overrides need their own contrast/appearance checks in all six combinations.

### Product-owned API types and generic core

Generate `paths` from the product's OpenAPI contract in the product repository or its own API types
package. Rice UI never imports that package. The product supplies those types to the factory:

```ts
import { createProductClient, unwrap } from '@moabualruz/rice-ui-core';
import type { paths } from './generated/product.paths';

const client = createProductClient<paths>({ baseUrl: productOrigin, session });
const load = () => client.GET('/api/v1/items').then(unwrap);
```

The endpoint above is illustrative; only the product's generated `paths` decides whether it exists.
Web may use same-origin defaults, while Tauri/native/Node must supply the product origin. The product
owns record-to-table/shell/view-model mapping. Unknown counts, coverage and freshness remain unknown,
not zero. Use normalized `ApiError`/`loadError` fields for code/correlation-id presentation without
logging raw server bodies or credentials. [Core](../packages/core/README.md) is the API reference.

### SSE and lifecycle

Use core `subscribe` or `useLive`, not browser `EventSource` (which cannot attach Bearer headers and
is not a React Native API). `subscribe` accepts the same session, a streaming `fetch`, abort signal,
last event ID and `onEvent`; close/abort it when its owner exits. `useLive(load, dependencies, {
url, session, stream, activity, isRelevant })` coalesces refetches and exposes `stale`, state and
failure. Products decode their event payloads and supply relevance filters; no Observe event kinds,
machine-health routes or sibling live bus enter the shared packages.

React Native can explicitly inject `fetch` from `expo/fetch`; a nonstreaming fetch becomes an
`unsupported` failure and only that reason permits the automatic polling fallback. Supply an
AppState-backed activity adapter on native, or core's `visibilityActivity` on web. Preserve
Last-Event-ID replay and heartbeat/reconnect limits. A 401/403 is not a polling/reconnect success.
Tauri's webview origins are cross-origin to the server: allow only the intended origins and required
request headers such as Authorization/Last-Event-ID in server CORS. Do not assume webview cookies
work because same-origin browser cookies worked. Authorize every stream on the server.

### Sessions and authorization

Pass **one session** to the typed client and every `useLoad`, `useLive` and standalone subscription.
Do not combine session mode with legacy `getToken`/`onUnauthorized`. Expired, revoked or denied
sessions close streams, stop retries/polling and never present cached data as fresh; verify these
transitions against the product server, not only a stub. The server owns actual authorization and
revocation. Federation descriptors/links do not authorize an upstream or sibling request.

- Web loopback/same-origin: `createWebSession({ origin, csrf })`, an HttpOnly server cookie and
  same-origin CSRF protection. Confirm a session with the product endpoint before authenticating
  the client. Missing CSRF or a different origin must fail closed.
- Tauri: the vendored OS-store bridge uses Keychain, Secret Service or Credential Manager and only
  narrowly granted local IPC commands. An unavailable store is an error, not a file/localStorage
  fallback. OIDC is public-client code flow with PKCE and a bounded owned callback.
- Expo: use the template's SecureStore and native auth-session/PKCE lifecycle. Public client ID,
  issuer and server URL are configuration, not client secrets. No token in URLs or logs.

Displayed identity claims are not permissions. The product server validates access tokens and owns
identity/group mapping. Enabling updater configuration does not authorize silent updates or provide
release signing. Qualification of an adapter or a component is not a product auth/device acceptance.

## 4. Go embed and strict local CSP are separate acceptance checks

Build Vite with `base: './'`, hashed external JavaScript, extracted CSS and local fonts/images. Embed
the **built output**, including hidden asset entries when needed, using `//go:embed all:dist` and
`fs.Sub`. Serve it under the product's actual mount path with correct MIME types, a deliberate SPA
fallback and the real CSP header. Test a non-root mount; do not accidentally serve index.html for a
missing JS asset. No remote dev server, CDN, inline script, `eval`, `unsafe-inline` or `unsafe-eval`.

Extracted StyleX CSS proves an asset strategy, **not** strict-CSP compatibility for every component.
React Aria may inject pressable styles, overlays may position through inline styles, IconSprite emits
an inline style, and dynamic StyleX/custom style props may violate policy. A successful Vite build,
Go embed, Storybook axe check or ordinary Tauri launch proves none of those cases absent.

[The strict-CSP contract](CSP.md) defines the bounded component/composition allowlist and the packed
consumer's browser tests under `default-src 'self'`. Do not use an unqualified Dialog, Popover,
overlay trigger, icon-dependent composition or dynamic style prop just because it is exported. Preserve
its injection/overlay negative controls: the gate must observe the blocked style and expected policy
violation, while approved positive compositions have no violations. Extending the allowlist requires
an actual exact-policy browser proof with the selected package bytes, not relaxing the policy.
Remote API/OIDC access needs separately approved exact `connect-src` origins and server auth/CORS;
that is not the all-local `default-src 'self'` proof.

## 5. Copy the accessibility pipeline, including the failing control

[Accessibility gate](accessibility-gate.md) is the detailed ticket-10 recipe. Copy the maintained
Storybook/Vite integration (`packages/web/.storybook/main.ts`, changing only its `stories` glob; verify with
`node scripts/check-toolchain.mjs --recipe <main.ts>`), token preview decorator, `packages/web/e2e/catalog.ts`, specs, static
server and Playwright config into the product's owned harness. Pin the harness versions and read
actual CI selection/configuration rather than copying historical shard counts from a report.

The catalog helpers are published, not copied: import them from the web package
(`import { stories, openStory, switchMode, withAxeRetry, PAGE_LEVEL_RULES, THEMES, MODES, WIDTHS } from '@moabualruz/rice-ui-web/catalog-checks'`)
and keep the product's own specs. They read Storybook's index.json, open a story in a theme and mode, switch
the mode and retry the known axe race once. The browser prefers the same mode, so a product that follows it
needs no setting of its own. `STORY_FILTER` narrows a local run; `AXE_RETRY_LOG` records the
retries.

`switchedOffButtons(directory)` from the same module reads the product's `.tsx` files and names every button that is
disabled because its own call runs. A browser takes the keyboard focus from a disabled button; `isPending` blocks the
press and keeps the focus. Expect an empty list in one unit test instead of keeping a pattern in the product. `tags` adds
other components, `waiting` replaces the names that count as a wait.

Required product checks:

1. Typecheck and Biome accessibility lint; all product stories have default, disabled, loading,
   empty, error, long-text and dense cases (or justified n/a). The passing run enumerates the built
   story index, not a hand-picked subset.
2. Rendered axe with contrast in 3 themes x 2 modes at 320, 768 and 1280 CSS px. Preserve keyboard,
   focus restoration, 320 px reflow, 200 percent zoom, 24 px targets, forced colors and reduced
   motion. Use the manual WCAG 2.2 AA checklist for what automation cannot establish.
3. Keep the tagged unnamed-button negative story out of positive scans. The positive harness must
   detect its critical `button-name` violation in a dedicated assertion. Separately run
   `AXE_NEGATIVE=1` against `negative-control.spec.ts`, expecting zero violations so that **the test
   fails**. The surrounding CI job succeeds only on a nonzero native exit **and** the expected
   `button-name` finding; install/server/timeouts or unrelated failures do not count.
4. Build native and run the product's Maestro flow on its selected iOS/Android device slot. Include
   the typed client, shell, table/list and SSE stub, not only a package import/bundle. Native role
   assertions and layout tests are useful but do not prove VoiceOver/TalkBack; retain actual
   screen-reader evidence separately, with platform/device/channel labels.
5. For Tauri/embedded web, repeat relevant rendered checks in the real webview/server surface,
   including auth, lifecycle and the applicable CSP. Keep OS/native versus translated evidence
   distinct. A Linux Playwright WebKit run is not a physical Safari/device proof.

## 6. Enforce the dependency and domain boundary

Run `node scripts/check-boundaries.mjs` in the Rice UI repository and
`node --test scripts/check-boundaries.test.mjs` for its negative controls. The maintained lint reuses
TypeScript's Apache-2.0 compiler API already installed here; no new dependency graph tool is needed.
It scans package source ASTs (including colocated tests/stories), resolves relative/tsconfig aliases,
checks all manifest dependency scopes and reports file/line/rule. Invalid syntax, source symlinks,
unknown aliases and unchecked computed module loads fail closed.

| Package | Allowed Rice UI imports | Forbidden coupling |
| --- | --- | --- |
| tokens | none | core/web/native, product/API packages, platform runtime; its existing StyleX token compiler dependency is allowed |
| core | none | tokens/web/native, DOM renderers/types/globals, React Native/Expo/Tauri runtime imports; React hooks and standard Fetch/Web Crypto/streams are allowed |
| web | tokens, core | native, product/API packages, another package's checkout source |
| native | tokens, core | web, product/API packages, another package's checkout source |

The foundation spec/ticket's early phrase **"types and vocabulary only"** for web/native-to-core is
superseded by the delivered headless contract. Generic runtime models, `useFederationPanel`, session,
config, graph, data and viewer helpers are intentional shared behavior. Banning their value imports
would break the approved 0.5.0 federation/components rather than prevent product coupling. All core
subpaths remain headless and all products supply their own generated types. This clarification does
not permit a product transport/store/API dependency or DOM/native renderer inside core.

Core's existing optional browser-origin defaults read only `globalThis.location.origin`; the
structurally injected visibility adapter does not require a DOM type or renderer. The lint permits
these narrow compatibility seams and standard cross-platform web APIs, not `Location`,
`HTMLElement`, `window`, DOM manipulation or platform imports. Unit/story code may use its harness
and shared **JSON** fixtures under `core/test/fixtures`; that exception grants no runtime source
imports. The existing `web/src/config/fixtures.ts` is story/test-only, and production code may not
import it. Test-only local JSON fixture enumeration is not a computed production module-loader
exception.

No package imports any `@moabualruz`/`@rice` product or generated API package, even type-only. Package
names alone are not the check: resolved aliases, npm aliases, relative escapes and manifest links
cannot silently redirect an allowed library name to another owner. Products must apply the same
ownership rule to their source/dependency graph: importing Rice UI does not permit importing a
sibling product's UI/store or moving domain vocabulary into a shared library. The lint is a static
boundary guard, not a proof that arbitrary code or every external dependency is runtime-neutral.

## Published web plus native reference

[`fixtures/adoption/`](../fixtures/adoption/README.md) is an independent product using published
exact 0.5.0 packages and a committed portable npm lock. It owns its OpenAPI paths, typed GET and
SSE refresh hook; web renders AppShell/DataTable, while Expo renders ScreenContainer/DataList (the released 0.5.0 names; the
native packages now call them AppShell and DataTable, see docs/STANDARD.md).
The unchanged Expo template baseline has its own release-specific provenance lock.

`npm run check:adoption` rejects workspace links, nonregistry sources, incorrect pins and template
drift. The canonical pack phase installs that lock independently, verifies generated paths,
type-checks both surfaces, builds Vite and both Hermes outputs, then exercises actual HTTP/SSE and
full-page Chromium axe. It does not start device tools. Native execution evidence, when available,
is recorded separately; a Hermes build alone cannot satisfy a Maestro or screen-reader criterion.
This reference targets 0.5.0, not compatibility with the historical 0.1.0 adoption ticket baseline.

## 7. Upgrade as a product change

1. Select the new immutable release/tag and read its changes/platform availability. Update every
   used Rice UI pin together; verify new tarball digests and npm integrity. Never overwrite an old
   release archive. Review license/SBOM and exported API changes.
2. Vendor a fresh template into a new baseline directory; review the tagged per-file diff and
   deliberately reapply product adaptations. Keep the old lock/baseline for rollback. Change npm,
   Cargo and template locks together only after fresh isolated installation succeeds.
3. Re-run boundary, pin, type, unit, build, accessibility and both negative-control checks. Check
   no workspace links, product-generated API binding, shell/table/list wiring, SSE resume/abort,
   session expiry/revocation and product-specific auth/CORS. Strict CSP additionally requires its
   exact-policy positive and injection/overlay negative browser proof.
4. Run the product's actual device/webview acceptance on the supported targets and repeat manual
   screen-reader/keyboard checks affected by the change. An Expo SDK bump also follows the pin
   and UIScene probe procedure in AGENTS.md. Record only the scope actually executed.
5. Release through the product's own reviewed gate/signing process. Roll back by reverting product
   pins and locks to the retained immutable release, not by altering a published package version.

## 8. Observe extraction parity map and evidence limits

Observe adoption remains gated on retirement closeout; this document does not edit or schedule
Observe main. The research assessment is
`rice-kb:docs/research/56-observe-frontend-extraction-inventory.md` revision 1 (2026-10-12), assessed
at **e72ad69a53a742b867003a972f53bb5680b6c2aa**, without build or execution. That exact commit object
was independently read with `git show` for the listed `web/src` modules on 2026-10-13, without a
checkout/worktree or any mutation. Rice UI equivalents were inspected at source baseline
**2814c648bcc0132aa4e95908aab3a3202c53dede**. This verifies source/export relationships, **not**
byte parity, behavior parity, migration compatibility or execution of Observe against 0.5.0.

| Observe source at e72ad69 | Rice UI equivalent / ownership disposition | Source comparison result |
| --- | --- | --- |
| `tokens/tokens.stylex.ts`, `tokens/themes.css` | tokens source/generator, theme CSS, StyleX constants and native values; ticket 08 | Same three-theme/two-mode architecture; additional roles and documented contrast changes mean not byte-identical. Token ownership handoff remains the token contract's condition. |
| `ui/kit.tsx` | web Button/IconButton/Kbd/Seg/Badge/Status/Empty/Failed/Skeleton/ViewHead/Hints/Legend; native component availability in manifest; tickets 15-18 | Generic primitives exported. Observe's Pri/Who and product status/word choices stay in the product; map presentation explicitly, do not copy its domain defaults. |
| `ui/Icon.tsx` | web Icon/IconSprite with supplied `IconSymbols` | Generic sprite mechanism exported. Observe `kindIcon`/item-kind symbols are product-owned, not a family vocabulary promise. IconSprite is not strict-CSP-qualified. |
| `ui/media.stylex.ts` | `@moabualruz/rice-ui-web/media.stylex` `bp` | Source subpath exists for compile-time StyleX use; do not infer behavior from a JS root import. |
| `ui/charts.tsx` | web Gauge/Meter/Spark and series charts; core chart models; native charts; ticket 19 | Generic surfaces exist. Observe fleet level thresholds/words remain a product decision; chart props/data/table alternatives require adaptation, not drop-in parity. |
| `views/Palette.tsx` | web CommandPalette/useCommandPalette plus core `/shell` palette shapes; native palette; ticket 20 | Reusable command/search presentation exists; Observe Item, shortId, scope/search transport and cmdk-specific view contract are not imported. |
| `shell/Rail.tsx`, `TopBar.tsx`, `StatusLine.tsx` | AppShell/RailNav/TopBar/StatusLine with supplied navigation/identity/counts; ticket 20 | Generic shell exports exist. Observe Whoami/shortId dependencies and navigation content stay outside the library. |
| `views/GraphExplorer.tsx` xyflow wrapper | web GraphCanvas/GraphOutline/ExplainTree/ImpactPreview, core `/graph`, native outline fallback; ticket 22 | Generic xyflow canvas and headless models exist. Observe getGraph/mutate/Item/Relation, scope/fanout policies and domain graph editor are product-owned. Native canvas parity is not claimed. |
| `lib/live.ts` | core subscribe/useLive with injected relevance/activity, session and SSE options; ticket 05 | Generic live-query lifecycle is present, but Observe's WatchMessage fan-out/machine-health optimization is deliberately not copied. Product SSE decoding/migration must be proven. |
| `lib/useLoad.ts` | generic core useLoad/useLive | Load/error/freshness hooks exported. Observe pushed-delta application/WatchMessage semantics are not equivalent by name and remain product adaptation work. |
| `lib/api/client.ts` | `createProductClient<Paths>` plus product-generated paths; ticket 04 | Generic typed factory exported; Observe schema components, API helpers and same-origin policy are not shared generated types. |

The remaining product-like fixture acceptance in issue 24 is deliberately **open**: published-package
web/Node checks and production Expo bundles are not proof that a vendored Expo product with generated
paths, typed client, shell, table/list and SSE stub passes its Maestro flow on an allocated device.
That needs an authored product fixture, committed standalone locks/vendor provenance, an explicit
device slot and actual execution. No device work is performed by this docs/lint change. Source parity
above does not close the Observe migration or retirement acceptance either.
