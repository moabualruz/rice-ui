# Origin of this repository

rice-ui was seeded from the `web/` directory of Rice Observe, with path history, then restructured into
npm workspaces. The Observe-specific code was removed in normal commits; `git log` still shows the
original Observe web commits underneath.

| Item | Value |
| --- | --- |
| Source repository | https://github.com/moabualruz/rice-observe |
| Observe main revision split from | `e72ad69a53a742b867003a972f53bb5680b6c2aa` |
| Subtree split revision (tip of the seeded history) | `599cb92babf740259d41b4fb4727b07c1fbee031` |
| Seeded commits | 179 |

Seeding commands, run in a fresh clone of Rice Observe (not its working checkout):

```
git subtree split --prefix=web -b observe-web-history
# then in this repository: git init -b main; git fetch <clone> observe-web-history; git reset --hard FETCH_HEAD
```

## Files copied in from outside web/

| Here | Observe path at e72ad69 |
| --- | --- |
| `packages/tokens/design/tokens/` (DTCG 2025.10, converted 2026-11-28) and `design/base.css` | `docs/design/od/unified/tokens.css` |
| `packages/tokens/design/fonts/` | `docs/design/od/unified/fonts/` (generated from the Fontsource npm packages) |

The copied `tokens.css` was converted on 2026-11-28 into W3C DTCG 2025.10 files under `packages/tokens/design/tokens/`
(layered by `design/rice.resolver.json`); its rules that are not tokens (font faces, element rules, the shell) became
`design/base.css`. `packages/tokens/scripts/gen-tokens.ts` regenerates `src/themes.css`, `src/tokens.stylex.ts`,
`src/stylex-themes.ts` and `src/values.ts` from them. The design owner in Observe is still
`docs/design/od/unified/tokens.css`; a change there is copied here by hand into the DTCG files and regenerated
(`scripts/diff-observe-tokens.sh` compares it with the generated `themes.css`).

## Where the moved code came from

| Here | Observe path (web/) |
| --- | --- |
| `packages/tokens/src/tokens.stylex.ts`, `themes.css`, `tokens.test.ts` | `src/tokens/` |
| `packages/tokens/scripts/gen-tokens.ts` (rewritten in TypeScript for DTCG) | `scripts/gen-tokens.mjs` |
| `packages/web/src/ui/kit.tsx`, `Icon.tsx`, `charts.tsx`, `media.stylex.ts` | `src/ui/` |
| `packages/web/src/useMedia.ts` | `src/lib/useMedia.ts` |
| `packages/core/src/useLoad.ts` | `src/lib/useLoad.ts` |
| `packages/core/src/client.ts` | `src/lib/api/client.ts` |

Removed, not replaced (the prototype or the product apps bring their own): the Observe shell, views,
App, `lib/api.ts` and its generated `schema.d.ts`, the live-event bus, item-kind icons, the Pri and Who
parts and the fleet utilisation words. See the commit message of the restructure for the exact list.

## Contributed components

Components added to the kit for a product carry an `origin` record in their manifest entry
(`packages/web/manifest/components/*.json`, shipped in `components.json`), so a later license review of the kit has
the facts per component:

- `written`: built here from nothing, with the product or ticket it was done for;
- `adapted`: the visual design, the interaction or the logic follows code at a pinned revision of another repository.
  The record names the repository, the full commit, the source paths, the license those files state and which of the
  three was adapted. The kit code itself is written for the kit stack (React Aria and StyleX) unless `logic` is listed.

The license in an `adapted` record is the source's, recorded as stated. It is not part of the base library allow-list,
which covers the dependencies the kit installs. A contribution is not held back by its source license; the owner
reassesses the kit license when the contributing work is done.

The table below lists every contribution with its source; the manifest entry is authoritative.

| Component | Contributed for | Origin |
| --- | --- | --- |
