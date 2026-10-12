# Consumer fixtures

Three small consumers that install the packed tarballs (never workspace links) and prove they build and render
(ticket rice-ui-v1/06). They are templates: `scripts/fixtures.mjs` copies each to `.pack/fixtures/<name>`, writes its
`package.json` dependencies as `file:` references to the tarballs from `scripts/pack-check.mjs`, installs, runs the
check, and then verifies that no `node_modules` entry of the copy is a symlink and that every `@moabualruz` package
resolves inside the copy.

- `web`: Vite 8 with React 19. Imports `@moabualruz/rice-ui-web` (ActionButton, Dialog, DataTable), `rice-ui-tokens`
  (`themes.css`, a font file, the value tables) and `rice-ui-core`; resolves `stylex.css`, `themes.css` and `fonts/*`;
  builds; serves the build and runs axe-core 4.14.0 in Chromium over the rendered Button, Dialog and DataTable in 3
  themes x 2 modes. Needs Chromium from `npx playwright install chromium`.
- `expo`: Expo 57 on React Native 0.86.3. Imports `@moabualruz/rice-ui-native` and `rice-ui-tokens` and produces a
  production Metro bundle (Hermes bytecode) for iOS and Android with `expo export`.
- `node`: plain Node 24 ESM importing `@moabualruz/rice-ui-core`, plus a `tsc --noEmit` with `module: node16` that
  proves the published declaration files resolve under Node's ESM rules.

Run everything: `npm run build && node scripts/pack-check.mjs && node scripts/fixtures.mjs`.
