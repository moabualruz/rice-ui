# AGENTS.md - rice-ui

## Purpose

rice-ui is the private shared UI foundation for the Rice product family: design tokens, React web
primitives on StyleX, a headless client core (typed API client factory and a data-loading hook), React Native
components and headless authoring editors. It was seeded from the Rice Observe `web/` directory (see
`docs/ORIGIN.md`).

Packages (npm workspaces, scope `@moabualruz`):

- `packages/tokens` (`@moabualruz/rice-ui-tokens`): one W3C DTCG 2025.10 token source (`design/rice.resolver.json`:
  base, theme, brand overlay, mode, density) generates `themes.css`, `tokens.stylex.ts`, `stylex-themes.ts` and the
  plain `values.ts` for React Native. Run `npm run gen:tokens` after editing the source; the parity test fails while
  outputs drift. The token contract (owner, roles, density, brand overlays, the Figma and Tokens Studio import, the
  contrast gate and its pair list, forced colors, reduced motion, tone glyphs, bundled fonts)
  is in `packages/tokens/README.md`; `scripts/diff-observe-tokens.sh <observe-checkout>` prints the drift
  against Observe's copy.
- `packages/web` (`@moabualruz/rice-ui-web`): StyleX primitives, charts and icons.
- `packages/core` (`@moabualruz/rice-ui-core`): `createProductClient<Paths>()` over openapi-fetch,
  `useLoad` (text `error` and structured `loadError`), the fetch-based SSE `subscribe` and `useLive`; the `/viewers` subpath holds the
  diff, log and timeline models behind `Diff`, `LogViewer` and `Timeline` (`docs/viewers.md`) and `/graph` the graph, explain and impact models (`docs/graph.md`). It carries no product API types; each product
  binds its own generated paths. See `packages/core/README.md`.
- `packages/native` (`@moabualruz/rice-ui-native`): React Native Button, Dialog, FlashList data list and SVG line chart on the native token object; source-consumed by Metro; jest-expo tests.
- `packages/editors` (`@moabualruz/rice-ui-editors`): headless workflow and decision authoring editors over the rice-flow canonical model; `@moabualruz/rice-flow-model` is its exact peer, installed in this workspace from the verified tarball under `vendor/rice-flow/` (see its README). Headless like core (`check:boundaries`).
- `apps/native-playground`: Expo SDK 57 / React Native 0.86 app (no EAS). `apps/desktop`: Tauri 2 shell around the Storybook catalog build.
- Proof tooling: `packages/core/test/serve-live-stub.ts` (stub API server as a process), `apps/desktop/probe` plus `scripts/desktop-probe.sh` (CORS, cookie and SSE probe from inside the Tauri webview; run `npm run probe -w @moabualruz/rice-ui-desktop` after the catalog build and before `npm run bundle`, because Tauri embeds the catalog output in the binary), `apps/native-playground/a11y/` (TalkBack and VoiceOver harness). The playground screen is chosen at bundle time by `EXPO_PUBLIC_RICE_SCREEN` (`live` for the SSE proof, `catalog` for the owned native catalog and its Maestro flow, see `docs/native-catalog.md`, `viewers` for the catalog over Diff, LogViewer and Timeline and `.maestro/viewers.yaml`, see `docs/viewers.md`, `graph` for the catalog over ExplainTree, GraphOutline and ImpactPreview and `.maestro/graph.yaml`, see `docs/graph.md`; `editors` for the catalog over WorkflowAuthoring and DecisionAuthoring and `.maestro/editors.yaml`, see `docs/native-catalog.md`; any other value for the components); Metro and Gradle cache the inlined value, so clear `/var/folders/.../T/metro-cache` and `android/app/build/generated/assets` when switching. `.github/workflows/windows-eval.yml` runs the Windows evaluation VM job; WebView2 ignores its DevTools argument for an elevated host, so the job starts the shell through a limited scheduled task.
- `docs/prototype-results.md`: per-target results of the cross-platform prototype (ticket 05); `docs/prototype-evidence/` holds its screenshots.
- React, react-dom and react-native are pinned by root `overrides` (RN 0.86 needs react 19.2.3 exactly); keep one hoisted copy of each. See "Pinned React and React Native" below.

## Tracking and planning

- Rice Observe is the tracker. Planning, tickets, specs and research live in the rice-kb source, effort
  `wayfinder-rice-products` (Rice document paths under `.scratch/wayfinder-rice-products/`; they are identities, not
  local files). Use the Rice MCP tools or `rice-client`
  (`search`, `context`, `document_read`, `document_write` with the exact expected revision).
- Planning, scratch and tracker files belong in Rice, not in this repository.

## Working rules

- Changes land through a pull request from a feature branch into `main`; branch protection requires the CI
  checks and refuses force pushes. The pre-commit hook runs the dash check.
  Enable it once per clone: `git config core.hooksPath .githooks`.
- npm and Node 24 (`.node-version` through mise, `engines`; npm pinned by `packageManager`). No other package
  manager. Each clone or worktree owns its `node_modules`.
- No Python, in any form. Use Bash, Node or TypeScript.
- No em dash or en dash in any file, commit message or Rice text (`scripts/check-no-dashes.sh`, enforced
  by the hook and CI). Use a hyphen, comma, semicolon, colon or parentheses.
- No AI attribution trailers in commits.
- Free open source before custom components. Before building a component, check an existing library for
  license (permissive), maturity, accessibility and the platforms it covers (web, iOS, Android, Tauri);
  record the check in the PR or ticket.
- Packages never become a runtime service. They are libraries; products pin exact versions.
- No proprietary CuraOS UI is copied here.
- Credentials stay out of the tree. Nexus auth stays in the user-level `~/.npmrc` or the environment. The
  repository `.npmrc` names no registry: the operator or runner environment selects it (`NPM_CONFIG_REGISTRY`), CI reads it from repository variables, and
  no tracked file, tracked archive or packed manifest may carry a private address, hostname, vault path or home path (`npm run check:private-endpoints`).
  Nothing is published from this repository until a ticket authorizes it: packing, the guard, the consumer fixtures and the CI `pack` job (dry run only) are described in `docs/publishing.md`. The five packages are versioned in lockstep (`node scripts/set-version.mjs X.Y.Z --lock`); `@moabualruz/rice-ui-native` ships compiled `dist`, so build before running Metro or the playground.

## Component contract

The standard is `docs/STANDARD.md`: one public name and one props contract per component on every platform, a web
renderer (React Aria Components and StyleX) and a native renderer (React Native, then `@rn-primitives/*` native paths,
then `@expo/ui`) behind it, W3C design tokens (2025.10 format) as the single token source (in
`packages/tokens`), and no React Strict DOM as a base. A component offered by both packages has `packages/core/src/contracts/X.contract.ts` (the `XProps` type, label
types and English defaults, exported through `@moabualruz/rice-ui-core/contracts`); the web and native files each
export `function X(props: XProps)` with exactly that type. Never give the same capability another name on one platform;
mark the platform `unavailable` and name the alternative in the reason. Components not converted yet are listed in
`packages/web/manifest/contract-baseline.json`, which may only shrink. User-visible words follow `docs/i18n.md`: a
`labels` prop first, then the `I18nProvider` catalog through `useLabels(scope, labels)`, then the English default from
the contract; native renderers set `direction` from `useI18n()` on their root.

Every exported component has one package-neutral metadata file `manifest/components/<Name>.json` (its name, the shared
`contract` and, under `implementations`, one entry per package; legacy per-package files in
`packages/web/manifest/components/` are still read while the component lanes move them, but one component may not be
split across both). Each package entry holds its exported symbols, per-platform availability `available | fallback | unavailable` with a reason, base
library with version and license, role, accessible name, keyboard behavior, stories, tests and evidence
paths, and for a component contributed by a product its `origin`: written here, or adapted from which repository,
revision, paths and stated license; see `docs/ORIGIN.md`). `npm run gen:manifest` builds `packages/web/src/manifest/components.json` (shipped in the web
tarball, rendered by the catalog page "Docs/Platform availability"). After an update of packages, also on the weekly branch `deps/weekly`,
`npm run gen:manifest-versions` writes the installed versions first; a library whose license changed stays red for a person. `npm run check:manifest` (CI, `ci`
job) fails when an exported value symbol of the web or native index has no entry, a referenced file is
missing, a base library's installed version or license differs from the entry or falls outside the
allow-list (MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC, OFL-1.1; MPL-2.0 only for dev-scope axe-core),
platform claims contradict the package, the committed `components.json` drifted, a counterpart carries another name, or
the shared contract rules of `docs/STANDARD.md` fail (both entries of a paired component declare the same `contract`
and both renderers take exactly its props type, or the name is in the shrink-only baseline).
Every web component entry also carries `storyConventions` (default, disabled, loading, empty, error, longText, dense: an exported story of the entry or a stated n/a); the check reads the story files. The Playwright catalog gate (axe at three widths in 3 themes x 2 modes, keyboard, reflow and zoom, target size, forced colors, reduced motion, and the `negative` control) reads `index.json`, so a new story is covered with no spec edit; see `docs/accessibility-gate.md`.
`npm run check:conventions` scans the web and native sources for color literals, `dangerouslySetInnerHTML`,
physical style properties and hard-coded user-visible strings (a heuristic; limits in the script header; an
exemption is `convention-ok: <reason>` on or above the line). Icon-only controls require a name by type
(`IconButton` needs `label`, enforced by `tsc`). User-visible words are props with English defaults.

## Pinned React and React Native

The pins follow the installed Expo SDK (`node_modules/expo/bundledNativeModules.json`), never npm `latest`
(RN 0.87.1 was `latest` while Expo 57 ships 0.86.3, and an unpinned install pulled a second React Native).
`npm run check:pins` (`scripts/check-pins.mjs`, Node, no dependencies; CI `ci` job, before the build) fails when:
root `overrides` for react, react-dom or react-native are not exact; more than one copy of any of the three
resolves in the lockfile or `npm ls` (it names the package that pulled the extra copy); a resolved version differs
from the SDK data; react does not satisfy react-native's own react peer range; a workspace peer range for them is
unconstrained or excludes the pin; FlashList or react-native-svg (SDK-bound pins) differ from the SDK data.
`npm run test:scripts` runs its negative tests against fixture lockfiles (`scripts/fixtures/pins`).

Expo SDK bump procedure:

1. Bump `expo` (and the SDK companions) in `apps/native-playground` and the packages, then `npm install`.
2. Read the new `node_modules/expo/bundledNativeModules.json`; set the root `overrides` and the FlashList and
   react-native-svg versions to its values, `npm install` again, and run `npm run check:pins` until it is green.
3. Run the native tests (`npm run test:coverage -w @moabualruz/rice-ui-native`) and both device smoke flows
   (`apps/native-playground/.maestro/smoke.yaml` on the iOS simulator and the Android emulator).
4. Run `npm run probe:uiscene`. It prebuilds the playground for iOS without `plugins/with-ios-scene-lifecycle.js` and
   prints `PLUGIN_REMOVABLE` or `PLUGIN_STILL_NEEDED` (exit 0 either way; Expo 57.0.27 prints
   `PLUGIN_STILL_NEEDED`). On `PLUGIN_REMOVABLE` delete the plugin and its `app.json` entry in the same change.
   `PROBE_KEEP_PLUGIN=1` is the positive control: it keeps the plugin and must print `PLUGIN_REMOVABLE`.

## Toolchain pins

rice-ui tests with the toolchain the products that consume it use (first Rice Observe, whose `web/` package.json and lock
resolve these exact versions): vitest and @vitest/coverage-v8 5.0.3 (the coverage provider's peer is exactly the vitest
version), @testing-library/react 16.3.3, and Storybook 10.6.2 (`storybook`, `@storybook/react-vite`, `@storybook/addon-a11y`).
They are exact pins in every workspace, never ranges. `npm run check:toolchain` (`scripts/check-toolchain.mjs`, Node, no
dependencies; CI `ci` job, before the build) fails when a workspace declares any of them with another spec, the lockfile
resolves another copy, the locked vite or vitest breaks a peer range, a direct Vite range admits the
vulnerable 8.3.0 through 8.3.2 releases, or the Storybook recipe lost an invariant.

The Storybook recipe is `packages/web/.storybook/main.ts`. A product copies it and changes only the `stories` glob (kept on
one line); `node scripts/check-toolchain.mjs --recipe <product .storybook/main.ts>` prints every other difference
(whole-line comments are ignored). The recipe sets `build.cssCodeSplit: false`: with code splitting the shared atomic
StyleX rules land in one story's chunk and the other stories render unstyled.

Bump procedure: change `TOOLCHAIN` in `scripts/check-toolchain.mjs` together with the products, update the exact specs in
`packages/*/package.json`, run `npm install`, then `npm run check:toolchain`, `npm run test:coverage` and the catalog build.

## Delivery checks

`npm run gate` is the merge gate. CI runs its phases on GitHub-hosted runners, and the required check `required` is what a merge waits for.
Its `ci` phase is these steps, useful one at a time while working:

```
npm ci
npm run check:pins
npm run check:toolchain
npm run test:scripts
npm run typecheck
npx biome check
npm run test:coverage     # vitest, 85 percent statements per file
npm run build
npm run check:private-endpoints   # after the build: it packs each package and scans the tarballs
bash scripts/check-no-dashes.sh
```

`npm run check:ready` (`scripts/readiness.mjs`) proves the checkout can run the gate: mise Node matching `.node-version` and the pinned npm, `git`, `bash`, `cargo` and
`rustc` on PATH, active committed hooks, generated inputs present. The committed `.githooks/pre-push` runs it and then
`scripts/pre-push-fast.sh` (shared tool: secrets, dashes, shell syntax; it refuses a direct push to `main` and a tag on an unmerged commit) and `scripts/pre-push-web.sh` (biome, pins, boundaries,
types and related tests) for what the branch changes.

Biome runs the accessibility lint group; do not disable a rule without a comment that says why.
