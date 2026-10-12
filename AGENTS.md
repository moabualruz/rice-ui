# AGENTS.md - rice-ui

## Purpose

rice-ui is the private shared UI foundation for the Rice product family: design tokens, React web
primitives on StyleX, a headless client core (typed API client factory and a data-loading hook) and,
later, React Native components. It was seeded from the Rice Observe `web/` directory (see
`docs/ORIGIN.md`).

Packages (npm workspaces, scope `@moabualruz`):

- `packages/tokens` (`@moabualruz/rice-ui-tokens`): one token source (`design/tokens.css`) generates
  `themes.css`, `tokens.stylex.ts` and the plain `values.ts` for React Native. Run `npm run gen:tokens`
  after editing the source; the parity test fails while outputs drift.
- `packages/web` (`@moabualruz/rice-ui-web`): StyleX primitives, charts and icons.
- `packages/core` (`@moabualruz/rice-ui-core`): `createProductClient<Paths>()` over openapi-fetch,
  `useLoad`. It carries no product API types; each product binds its own generated paths.
- `packages/native` (`@moabualruz/rice-ui-native`): React Native Button, Dialog, FlashList data list and SVG line chart on the native token object; source-consumed by Metro; jest-expo tests.
- `apps/native-playground`: Expo SDK 57 / React Native 0.86 app (no EAS). `apps/desktop`: Tauri 2 shell around the Storybook catalog build.
- `docs/prototype-results.md`: per-target results of the cross-platform prototype (ticket 05); `docs/prototype-evidence/` holds its screenshots.
- React, react-dom and react-native are pinned by root `overrides` (RN 0.86 needs react 19.2.3 exactly); keep one hoisted copy of each.

## Tracking and planning

- Rice Observe is the tracker. Planning, tickets, specs and research live in the rice-kb source, effort
  `wayfinder-rice-products` (`.scratch/wayfinder-rice-products/`). Use the Rice MCP tools or `rice-client`
  (`search`, `context`, `document_read`, `document_write` with the exact expected revision).
- Do not create local planning, scratch or tracker files in this repository.

## Working rules

- Work on `main`. No git worktrees. Commit normally; the pre-commit hook runs the dash check.
  Enable it once per clone: `git config core.hooksPath .githooks`.
- npm and Node 24 (`.nvmrc`, `engines`). No other package manager. Each clone owns its `node_modules`.
- No Python, in any form. Use Bash, Node or TypeScript.
- No em dash or en dash in any file, commit message or Rice text (`scripts/check-no-dashes.sh`, enforced
  by the hook and CI). Use a hyphen, comma, semicolon, colon or parentheses.
- No AI attribution trailers in commits.
- Free open source before custom components. Before building a component, check an existing library for
  license (permissive), maturity, accessibility and the platforms it covers (web, iOS, Android, Tauri);
  record the check in the PR or ticket.
- Packages never become a runtime service. They are libraries; products pin exact versions.
- No proprietary CuraOS UI is copied here.
- Never commit credentials. Nexus auth stays in the user-level `~/.npmrc` or the environment. The
  repository `.npmrc` only maps `@moabualruz:registry` to the Nexus npm-hosted repository on mkh-pc.
  Nothing is published from this repository until a ticket authorizes it.

## Delivery checks

Run before a push (CI runs the same on a self-hosted runner, Node 24):

```
npm ci
npm run typecheck
npx biome check
npm run test:coverage     # vitest, 85 percent statements per file
npm run build
bash scripts/check-no-dashes.sh
```

Biome runs the accessibility lint group; do not disable a rule without a comment that says why.
