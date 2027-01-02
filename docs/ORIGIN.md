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

## Static skins

| Here | Source | License |
| --- | --- | --- |
| `aurora`, `docs-aqua` in `packages/tokens/src/static-skins.ts` | `Cura-OS/curaos-docs-site` at `795da6c3c045483822fe66bb8267180da10602ad`, `src/design-tokens.ts` | Apache-2.0 |
| `atlas`, `graphite` in `packages/tokens/src/static-skins.ts` | `Cura-OS/curaos-website` at `3b5a482ffe7b1060c0250978ac27f4c8e8f328db`, `src/design-tokens.ts` | Apache-2.0 |

Only token values were taken; no font, icon, artwork or page rule. Neither revision has a NOTICE file. Rice UI changed the
`fg-subtle` lightness and added the interaction roles (`packages/tokens/README.md`, "Standalone static skins").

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
| AnimateInView | rice-ai-gateway S00-07 | adapted (visual design, interaction) from new-api@04dfcbb `web/src/components/animate-in-view.tsx` (AGPL-3.0-or-later) |
| Avatar | rice-ai-gateway S00-07 | adapted (visual design, interaction) from new-api@04dfcbb `web/src/components/ui/avatar.tsx` (AGPL-3.0-or-later); initials in core `initials` |
| Card | rice-ai-gateway S00-07 | adapted (visual design) from new-api@04dfcbb `web/src/components/ui/card.tsx`, `ui/titled-card.tsx` (AGPL-3.0-or-later) |
| CodeEditor | rice-ai-gateway S00-07 | adapted (visual design, interaction) from new-api@04dfcbb `web/src/components/json-code-editor.tsx`, `json-code-editor/json-code-editor-utils.ts`, `json-editor.tsx` (AGPL-3.0-or-later); JSON checks in core `checkJson`, `formatJson` |
| CopyButton | rice-ai-gateway S00-07 | adapted (visual design, interaction) from new-api@04dfcbb `web/src/components/copy-button.tsx`, `web/src/lib/copy-to-clipboard.ts` (AGPL-3.0-or-later); copy in core `copyText` |
| DatePicker | rice-ai-gateway S00-07 | adapted (visual design, interaction) from new-api@04dfcbb `web/src/components/date-picker.tsx`, `datetime-picker.tsx`, `ui/calendar.tsx` (AGPL-3.0-or-later) |
| Disclosure | rice-ai-gateway S00-07 | adapted (visual design, interaction) from new-api@04dfcbb `web/src/components/ui/collapsible.tsx`, `ui/accordion.tsx` (AGPL-3.0-or-later) |
| Markdown | rice-ai-gateway S00-07 | adapted (visual design) from new-api@04dfcbb `web/src/components/ui/markdown.tsx` (AGPL-3.0-or-later); URL rule in core `safeUrl` |
| PasswordField | rice-ai-gateway S00-07 | adapted (visual design, interaction) from new-api@04dfcbb `web/src/components/password-input.tsx` (AGPL-3.0-or-later) |
| PasswordStrength | rice-ai-gateway S00-07 | adapted (visual design, logic) from new-api@04dfcbb `web/src/components/password-strength.tsx`, `password-strength-utils.ts` (AGPL-3.0-or-later); scoring in core `passwordStrength` (`packages/core/src/password.ts`) |
| ProgressBar | rice-ai-gateway S00-07 | adapted (visual design) from new-api@04dfcbb `web/src/components/ui/progress.tsx`, `ui/spinner.tsx`, `navigation-progress.tsx` (AGPL-3.0-or-later) |
| SankeyChart | rice-ai-gateway S00-06 | Written in Rice UI after checking VisActor React VChart 2.1.7 (MIT, already used by the gateway, web and Tauri) for weighted layout and pointer events. Rice UI uses its existing React Aria controls for keyboard access and takes the renderer from the consumer. |
| Select (multiple selection) | rice-ai-gateway S00-07 | written on React Aria Select; the need came from new-api@04dfcbb `web/src/components/multi-select.tsx` |
| Separator | rice-ai-gateway S00-07 | adapted (visual design) from new-api@04dfcbb `web/src/components/ui/separator.tsx` (AGPL-3.0-or-later) |
| TagField | rice-ai-gateway S00-07 | adapted (visual design, interaction) from new-api@04dfcbb `web/src/components/tag-input.tsx` (AGPL-3.0-or-later); tag rules in core `addTags` |
| Tabs | rice-ai-gateway S00-07 | adapted (visual design) from new-api@04dfcbb `web/src/components/ui/tabs.tsx` (AGPL-3.0-or-later) |

new-api@04dfcbb is `https://github.com/QuantumNous/new-api` at `04dfcbb7128982d78b63a2ecb15f6d20c7305f44`, read through
the rice-ai-gateway copy of its console (the same paths under `web/`). No upstream brand, logo or payment mark was carried.

### Open source checked before building (S00-07)

| Need | Checked | Decision |
| --- | --- | --- |
| Tabs, Disclosure, Separator, ProgressBar, TagField, DatePicker, PasswordField, CodeEditor, Select multiple | React Aria Components 1.22.1 (Apache-2.0, already the web base; web and Tauri, React Aria for the keyboard and screen reader behavior) | Built on its Tabs, Disclosure, DisclosureGroup, Separator, ProgressBar, TagGroup, DatePicker, Calendar, ToggleButton, TextField and Select. No new runtime dependency. |
| Card, Avatar, CopyButton | React Aria Components (no card or avatar primitive; Button for copy) | Plain elements on the tokens; React Aria Button for the copy action. |
| Markdown | marked 18.1.2 (MIT, no dependencies, the copied console's parser), react-markdown with remark-gfm (MIT, a unified and micromark dependency tree) | marked's lexer only, rendered by the kit as elements, so no HTML string is set and no sanitizer is needed; react-markdown was not taken for its dependency tree. |
| CodeEditor | CodeMirror 6 (MIT), yace (MIT, the copied console's editor) | Not taken: a text area with JSON checking covers the copied uses (settings JSON); a full editor is a product choice and can wrap CodeMirror later. |
| Password strength | zxcvbn-ts (MIT, ships large word dictionaries) | Not taken: the copied rules (length first, ASVS 5.0 6.2.1) are small and headless in core. |
| AnimateInView | motion (formerly framer-motion, MIT), react-intersection-observer (MIT) | Not taken: one IntersectionObserver and StyleX keyframes on the motion tokens cover the copied use, with reduced motion handled by the tokens. |
