# Consumer fixtures

Isolated consumers install packed tarballs, never workspace links, and prove they build and render.
`scripts/fixtures.mjs` copies the templates to `<pack dir>/fixtures/<name>`, writes `file:` tarball
dependencies and verifies package versions, isolation and registry integrity after installation.
It normalizes public registry dependency URLs, preserves private/local dependency endpoints and
integrity, then runs an actual `npm ci` and verifies the resulting portable lock did not change.
A failed prerequisite stops that fixture's dependent checks; the overall runner returns nonzero.

Generated locks are evidence/output, not source: change the generator rather than committing
`.pack/fixtures/*/package-lock.json`. Generated `.npmrc` sets `replace-registry-host=always`;
`NPM_CONFIG_REGISTRY` or explicit `--registry` selects the reachable endpoint. Public dependencies
use canonical public URLs in locks. Registry-installed private `@moabualruz/*` packages retain exact
Nexus URLs and require reachable private-scope configuration; they do not exist on public npm.

- `web`: Vite 8 with React 19. Imports `@moabualruz/rice-ui-web` (ActionButton, the deprecated alias of Button, Dialog, DataTable), `rice-ui-tokens`
  (`themes.css`, a font file, the value tables) and `rice-ui-core`; resolves `stylex.css`, `themes.css` and `fonts/*`;
  builds; serves the build and runs axe-core 4.14.0 in Chromium over the rendered Button, Dialog and DataTable in 3
  themes x 2 modes. Needs Chromium from `npx playwright install chromium`.
- `expo`: Expo 57 on React Native 0.86.3. Imports `@moabualruz/rice-ui-native` and `rice-ui-tokens` and produces a
  production Metro bundle (Hermes bytecode) for iOS and Android with `expo export`.
- `node`: plain Node 24 ESM importing `@moabualruz/rice-ui-core`, plus a `tsc --noEmit` with `module: node16` that
  proves the published declaration files resolve under Node's ESM rules.

- `embed`: Go serves the relative-base production web build from embedded files, with no runtime
  asset directory or CDN dependency; the browser check keeps its existing `default-src 'self'` policy.
- `tauri`: the provenance-locked rice-release template, installed from the tarballs, runs its tests
  and compiles a native Release binary. Run it explicitly with `--only tauri`; it does not launch an app.
- `csp`: a separate clean-HOME packed web consumer with strict-CSP positive and failing controls.
  Its bounded qualified subset and excluded components are documented in [CSP](../docs/CSP.md).
  Chromium touch emulation is not physical-device qualification.

- `adoption`: a committed-lock Vite plus Expo product using published exact 0.5.0 packages, its own
  generated API paths, AppShell/DataTable/ScreenContainer/DataList and real GET/SSE state.
  Its vendored Expo template has a release-specific provenance lock. The runner rejects workspace
  links and performs independent install, types, both Hermes exports and full-page Chromium axe.
  Prepared Maestro inputs are not native-run evidence. See [the reference](adoption/README.md).

The canonical `npm run gate -- --phase pack` builds, packs, installs Chromium, runs the default
Node/web/Expo/embed consumers, then the independent CSP proof, published adoption reference and
Tauri native binary fixture.
The complete local entry is `npm run gate`; CI runs the same steps as its `checks`, `unit`, `consumers` and `pack-tauri` phases.
See [repository prerequisites and registry policy](../README.md).

For a narrower consumer check after building and packing:

```sh
node scripts/fixtures.mjs --only node
node scripts/csp-fixture.mjs --pack-dir /absolute/disposable/pack --proof-dir /absolute/new/csp-proof
```

`RICE_UI_PACK_DIR` selects the pack output for the regular fixture runner. Pack-check replaces that
directory; never select approved release packs as output. CSP reads and verifies pack bytes without
modifying them; its proof directory must be new and outside the pack directory.
