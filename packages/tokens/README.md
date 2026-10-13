# @moabualruz/rice-ui-tokens

One token source, three outputs.

- `design/tokens.css` is the source. `npm run gen:tokens` (from the repository root) generates
  `src/themes.css` (the web CSS, in the lowest cascade layer), `src/tokens.stylex.ts` (StyleX variable
  names for web) and `src/values.ts` (plain values for React Native). `src/tokens.test.ts` and
  `src/native.test.ts` fail while the outputs drift or web and native disagree.
- Three themes (observatory, atelier, terminal) times dark and light, selected by `data-theme` and
  `data-mode` on web and by `ThemeProvider` on native. All colors are OKLCH; the native build converts them
  once to rgba.

## Ownership

Today the design owner is still Rice Observe `docs/design/od/unified/tokens.css`; this file was copied from
it (see `docs/ORIGIN.md`) and edits made there are copied here by hand. `scripts/diff-observe-tokens.sh
<observe-checkout>` prints the drift between the two files (read-only, manual, it never edits either; add
`--strict` to exit 1 on drift in Observe-owned roles). Once Observe adopts these packages
(rice-observe-family-v1 issue 12) `design/tokens.css` is the sole source and Observe's copy is deleted.
Until then any rice-ui-only edit to an Observe-owned value must be reported to Observe; the two so far are:

- `--cat-4` in observatory light, `oklch(0.680 0.150 132)` to `oklch(0.640 0.150 132)`;
- `--cat-3` in atelier light, `oklch(0.700 0.140 85)` to `oklch(0.650 0.140 85)`.

Both chart series were under 3:1 against the surface (2.68 and 2.62) and failed the contrast gate below.
Every other new role is additive.

## Roles added by the token contract

Per theme and mode, with text, tint and border: `stale-*`, `unknown-*`, `partial-*` (`fg`, `bg`, `border`).
Single roles: `focus-ring`, `selection`, `overlay-scrim`, `diff-add`, `diff-remove`, `diff-context`,
`log-stderr`, and the five syntax roles of the code viewers (`syntax-keyword`, `syntax-string`, `syntax-number`, `syntax-name`,
`syntax-comment`; ticket 21), each measured over the sunk surface and the three diff tints in the contrast gate. The log viewer's
ANSI colors read the status roles over the sunk surface, which the gate also measures. Diff tints are translucent and are meant to be drawn over a surface; a diff line also carries
a `+` or `-` marker, never color alone.

## Gates

- Contrast: the pair list lives in the `@contrast` block at the end of `design/tokens.css` (one
  `kind foreground background [over backdrop]` line per pair). `src/contrast.test.ts` measures every pair
  in all six combinations: text 4.5:1, large text and non-text marks (borders, focus ring, status marks,
  chart series) 3:1, translucent colors composited over their backdrop first. A failure names the theme,
  mode and pair; a negative control with a lowered value proves the gate can fail. Add a pair for every new
  foreground and background combination a component ships.
- Forced colors: `@media (forced-colors: active)` maps the focus ring, borders and status marks to system
  colors and gives controls a real border (the UA drops box-shadow). Playwright emulation in
  `packages/web/e2e/forced-colors.spec.ts` shows a visible focus ring on Button, Dialog and DataTable.
- Reduced motion: under `prefers-reduced-motion` the `--dur-*` tokens resolve to `0ms` and transitions and
  animations are zeroed. React Native: `ThemeProvider` reads `AccessibilityInfo` and exposes
  `useReduceMotion()`; the theme's durations are `0` while it is on.
- Color is never the only carrier: `src/tones.ts` gives each tone (success, info, warn, danger, neutral,
  stale, unknown, partial) a glyph and shape; the web `Badge` renders it.
- Fonts: Inter and JetBrains Mono (OFL-1.1) are bundled under `design/fonts` with their license files;
  `src/contract.test.ts` fails on any remote font URL or `@import url(http`.
