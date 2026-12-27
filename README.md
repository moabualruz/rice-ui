# rice-ui

Private shared React and React Native UI foundation for the Rice product family. See `AGENTS.md` for
the rules, `docs/ORIGIN.md` for where the code came from and `packages/*/` for the individual packages.

```sh
mise exec "node@$(cat .node-version)" -- npm run gate
```

## Canonical qualification

Run the gate from the repository root with the mise Node pin in `.node-version` and the npm pin in `package.json`. It installs dependencies, checks
pins and package contracts, builds before dependent type checks, runs Biome and per-file coverage,
then packs and checks isolated Node, web, Expo, Go embed, strict-CSP and vendored Tauri consumers.
Each child failure stops dependent steps and returns a nonzero exit status. No registry publication
or application/device launch is part of this entry.

Vitest test and hook timeouts, plus the configured web Testing Library async helpers, default to
30000 milliseconds. Set `RICE_UI_TEST_TIMEOUT_MS` to tune shared-host budgets; finite values are
clamped to 1000 through 300000 milliseconds, and missing or invalid values use the default.

The `ci` and `pack` phases are the whole gate. CI runs their parts side by side: `checks` and `unit` hold the
steps of `ci`; `consumers` and `pack-tauri` hold the steps of `pack`. `--phase install` is the bounded
portable-lock installation check used by the manual Windows workflow. The existing catalog shards,
negative accessibility control, browser-engine and desktop jobs remain separate hosted checks;
passing the root gate alone does not claim that matrix passed.

The pack phase needs Chromium, Go, Rust/Cargo and the platform's Tauri build prerequisites. On Linux
this includes `webkit2gtk-4.1` via pkg-config. The gate installs the pinned Playwright Chromium and
adds `$HOME/.cargo/bin` to child PATH. `RICE_UI_PACK_DIR` selects a disposable pack output directory;
pack-check replaces it, so never point it at approved release packs. `RICE_UI_CSP_PROOF_DIR` must be
a new directory outside the pack output; when unset, the gate creates a unique `.csp-proof-*` path
and keeps only its `csp-report.json` after a good run. A folder you name yourself, and one of a failed run, stays whole.
See [consumer fixtures](fixtures/README.md) and the [bounded CSP contract](docs/CSP.md).

For a logged run, use an explicit shell with failure propagation:

```sh
bash -o pipefail -c 'npm run gate 2>&1 | tee "$1"' gate /absolute/path/to/gate.log
```

`npm run check` is the smaller build/typecheck/lint/coverage subset, not the complete qualification.
It also builds first, so a fresh clone does not require pre-existing `dist` outputs.

## Portable npm locks and registry selection

The shared `.npmrc` sets `replace-registry-host=npmjs` so public lock URLs use the selected registry and vendored tarballs stay local.
Select the reachable registry in the operator or runner environment:

```sh
# Public CI and default public installs
NPM_CONFIG_REGISTRY=https://registry.npmjs.org/ npm run gate
# Publishing machine pre-publish Nexus checks (fails closed without Nexus env vars)
NPM_CONFIG_REGISTRY=<private npm-group registry> RICE_UI_PUBLISH_REGISTRY=<private npm-hosted registry> just release-nexus-check
```

Public CI runs on GitHub-hosted `ubuntu-latest` against `https://registry.npmjs.org/` with no self-hosted runners, secrets or Nexus access. The private registry address itself lives in the publishing environment only; `npm run check:private-endpoints` fails the gate
when a tracked file, a tracked archive or a packed tarball carries a private address (`docs/publishing.md`).

Public registry dependency URLs use `https://registry.npmjs.org/` in committed and generated locks;
Nexus selection rewrites them during install without changing integrity. `npm run check:lock`
checks the root lock. `node scripts/portable-lock.mjs package-lock.json` performs the narrowly scoped
URL normalization, preserving explicit remote, file, git and link dependencies. This policy does
not enable `allow-remote=all`; an intentional remote dependency needs its own explicit policy.

Private `@moabualruz/*` packages are not published on public npm. Registry-consumer locks retain
the exact private Nexus URL and integrity; they need reachable, environment-specific private-scope
access. Do not replace those endpoints with fictitious public URLs. The public Windows installation
lane installs the root workspaces and public dependencies only, not private registry consumers.
Packed consumers use local approved tarballs instead. Independent installation evidence uses an
empty HOME plus explicit empty npm user/global configuration so ambient scope mappings cannot hide
an unreachable or missing package. See [adoption](docs/ADOPTION.md) for private/offline consumption.

## Linux browser gate

The `engines` job in `.github/workflows/ci.yml` (pushes to main only; pull requests run the Chromium shards) runs Firefox and WebKit keyboard specs and axe over
12 original stories on GitHub-hosted `ubuntu-latest`, inside the official Playwright Noble image:

```yaml
runs-on: ubuntu-latest
container:
  image: mcr.microsoft.com/playwright:v1.64.0-noble@sha256:06a9939e57531807f8d5fd76ce44b53165ffb7d7501d87ab10e285c20b1e971f
  options: --init --shm-size=1g
```

Use this pattern for other Rice web packages whose runner host is not an officially supported
Playwright distribution. The image supplies browsers and Ubuntu libraries; `npm ci` still installs
the repository's test package. Keep the image version equal to `@playwright/test`, verify its digest
with Docker, and update both pins together. The job checks that equality before building. No host
package installation, browser download, privileged container, host networking or shared IPC is needed.
The container's private network makes port 6007 safe across parallel runner slots.

Run `npm ci` and `npm run build-storybook -w @moabualruz/rice-ui-web` inside that image, then from
`packages/web`:

```sh
PW_ENGINES=firefox CATALOG_PORT=6007 CI=1 npx playwright test --project=firefox
PW_ENGINES=webkit CATALOG_PORT=6007 CI=1 npx playwright test --project=webkit
```

The commands fail the job on any regression, with no blanket retries or `continue-on-error`.
For a manual Docker run, copy tracked source into a disposable workspace with its own `node_modules`
and remove the owned container afterwards. Never run `npm ci` against a mounted active checkout's
shared dependencies. This tests Linux Playwright WebKit, not Safari on a physical Apple device.
