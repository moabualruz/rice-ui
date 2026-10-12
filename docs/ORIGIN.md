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
| `packages/tokens/design/tokens.css` | `docs/design/od/unified/tokens.css` |
| `packages/tokens/design/fonts/` | `docs/design/od/unified/fonts/` (generated from the Fontsource npm packages) |

`packages/tokens/scripts/gen-tokens.mjs` regenerates `src/themes.css`, `src/tokens.stylex.ts` and
`src/values.ts` from `design/tokens.css`. The design owner in Observe is still
`docs/design/od/unified/tokens.css`; a change there is copied here by hand and regenerated.

## Where the moved code came from

| Here | Observe path (web/) |
| --- | --- |
| `packages/tokens/src/tokens.stylex.ts`, `themes.css`, `tokens.test.ts` | `src/tokens/` |
| `packages/tokens/scripts/gen-tokens.mjs` | `scripts/gen-tokens.mjs` |
| `packages/web/src/ui/kit.tsx`, `Icon.tsx`, `charts.tsx`, `media.stylex.ts` | `src/ui/` |
| `packages/web/src/useMedia.ts` | `src/lib/useMedia.ts` |
| `packages/core/src/useLoad.ts` | `src/lib/useLoad.ts` |
| `packages/core/src/client.ts` | `src/lib/api/client.ts` |

Removed, not replaced (the prototype or the product apps bring their own): the Observe shell, views,
App, `lib/api.ts` and its generated `schema.d.ts`, the live-event bus, item-kind icons, the Pri and Who
parts and the fleet utilisation words. See the commit message of the restructure for the exact list.
