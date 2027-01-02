# @moabualruz/rice-ui-tokens

One token source in the W3C Design Tokens Format Module 2025.10 (DTCG), several outputs.

- `design/rice.resolver.json` (DTCG Resolver Module 2025.10) names the token files under `design/tokens/` and
  layers them: **base, then theme palette, then brand overlay, then mode (light, dark, forced colors), then
  density**. `npm run gen:tokens` (from the repository root) runs `scripts/gen-tokens.ts` and writes:
  - `src/themes.css`: the web CSS, in the lowest cascade layer `ro-base` (every StyleX rule wins over it):
    `:root` scales, a dark and a light block per theme (`data-theme`, `data-mode`), `data-density` blocks,
    then `design/base.css` (font faces, element rules, the shell, which DTCG cannot express), then the reduced
    motion and forced colors overrides of the variables (`!important`);
  - `src/tokens.stylex.ts`: `t` (every token as `var(--name)`, StyleX `defineConsts`) and three StyleX
    `defineVars` groups with the same literal names, `scale`, `palette` and `density`, for `stylex.createTheme`.
    They have no default values (`{ default: null }`), so StyleX emits no rule that could compete with the
    data attributes;
  - `src/stylex-themes.ts`: complete `createTheme` objects, `paletteThemes[theme][mode]` and
    `densityThemes[density]`;
  - `src/values.ts`: plain values for React Native: `scales`, `themes[theme][mode]`, `densities[density]`.
  `src/tokens.test.ts` and `src/native.test.ts` fail while the outputs drift or web and native disagree.
- Three themes (observatory, atelier, terminal) times dark and light, two densities (comfortable, compact).
  The rice palettes are OKLCH; the native build converts them once to rgba. A brand may use sRGB.

## The source files

| File | What it holds |
| --- | --- |
| `design/tokens/base.tokens.json` | Scales (type, space, radius, motion, shell geometry), the radius roles, z-index roles, the Arabic font fallback, and the density columns (a source group) |
| `design/tokens/theme/<theme>.tokens.json` | `palette.dark` and `palette.light` (a source group: values only, never emitted) and the theme's own scale overrides (the display font) |
| `design/tokens/mode/dark.tokens.json`, `light.tokens.json` | Every role as an alias of `{palette.dark.x}` or `{palette.light.x}` |
| `design/tokens/mode/forced-colors.tokens.json` | The system color each role takes under forced colors (`$extensions["dev.rice-ui"].system`) |
| `design/tokens/density/<density>.tokens.json` | The control sizes and target floor as aliases of the density columns |
| `design/contrast.json` | The pair list the contrast gate measures |
| `design/base.css` | CSS rules that are not tokens |

Modes and densities only select values through aliases; sets and the brand define them. So a brand that changes
`palette.light.accent` or `density.comfortable.control-md` reaches every mode and density without knowing them.

rice-ui extensions live under `$extensions["dev.rice-ui"]`: `source: true` on a group (values for aliases,
never emitted), `unit: "em" | "ch"` on a number (CSS units DTCG has no dimension unit for) and `system` on a
forced-colors color. Everything else is plain DTCG; unsupported features (`$extends`, color spaces other than
`srgb` and `oklch`, gradients, typography composites) fail the generator with the token path.

Pipeline choice (2026-11-28): an owned TypeScript reader (`src/dtcg.ts`, no dependencies) instead of Style
Dictionary 5, whose documentation says 2025.10 "does not have full support yet". It reads exactly the subset
above and is the same code products run through `rice-tokens`.

## Roles

- Radius roles: `r-action` (buttons), `r-field` (inputs), `r-surface` (cards, dialogs, sheets), `r-bar` (floating
  bars). Each aliases the radius scale (7, 7, 11 and 15 px); a brand sets its own (AirFVR: 8, 12, 20, 40).
- Z-index roles: `z-base` 0, `z-raised` 10, `z-sticky` 20, `z-drawer` 30, `z-overlay` 50, `z-toast` 70, `z-inspect` 100.
- Density roles: `control-sm`, `control-md`, `control-lg` and `target-min`. Comfortable (default, touch first):
  36, 44, 52 and a 44 px target. Compact (pointer first, the Rice Observe look): 28, 34, 40 and the WCAG 2.2 AA
  24 px target (web only). Web: `data-density` on `<html>`; native: `ThemeProvider density`. Native never goes below
  its platform floor in any density or brand: `targetMin` is raised to 44 pt on iOS (Human Interface Guidelines) and
  48 dp on Android (Material). The values are in the token source: the `dev.rice-ui` `platforms` extension of each
  density `target-min` (design/tokens/density/*.tokens.json), emitted as `platforms[density][platform]` in values.ts;
  `nativeTheme` takes `platform` (android, the larger floor, when not given) and raises `targetMin` to that floor last,
  and the native `ThemeProvider` passes `Platform.OS`.
- Fonts: `font-body`, `font-display`, `font-mono` and `font-arabic`. The bundled fonts are latin only, so the
  body stack and `font-arabic` end in Arabic-capable system faces (Noto Sans Arabic, Geeza Pro, Segoe UI, Tahoma).
- Per theme and mode, with text, tint and border: `stale-*`, `unknown-*`, `partial-*` (`fg`, `bg`, `border`).
  Single roles: `focus-ring`, `selection`, `overlay-scrim`, `diff-add`, `diff-remove`, `diff-context`,
  `log-stderr`, and the five syntax roles of the code viewers (`syntax-keyword`, `syntax-string`, `syntax-number`,
  `syntax-name`, `syntax-comment`; ticket 21). Diff tints are translucent and are meant to be drawn over a
  surface; a diff line also carries a `+` or `-` marker, never color alone.
- Destructive button: `danger-action-bg`, `danger-action-hover`, `danger-action-fg`, `danger-action-border`, and for
  React Native `danger-action-native-bg` and `danger-action-native-pressed`. They alias the outlined look by default
  (the web face is `surface`, the native face `surface-2`). Aqua fills them with its danger color and a contrasting
  label. The Aqua hover and pressed fills (`#7c211b` light, `#f1a5a0` dark) and the black label in dark mode are
  Rice UI candidates, not approved brand values, until the brand owner confirms them. Regenerate brand files when
  upgrading: a brand file generated before these roles keeps the Rice values for them.

`Avatar` reads the `avatar-*` roles and `Button` the `accent-hover`, `accent-pressed` and `danger-action-*` roles. The other roles
change no existing component: components adopt them as they are ported.

## Brand overlays

The restricted token package bundles `aqua` and `airfvr` under `design/brands/`. With the package installed,
run `rice-tokens preset aqua --out src/theme` or `rice-tokens preset airfvr --out src/theme` offline.
Regenerate from the shared preset rather than forking it. Presets check contrast before writing any files
and return exit code 1 on a miss. Use `--only css,stylex,values` to select outputs from the list below.
The AirFVR fixture is a separate negative test, not the shipped preset.

For native only, run `rice-tokens preset aqua --only values --out src/theme` as a build step.
From `src/App.tsx`, import `{ aquaBrand }` from `./theme/aqua.brand.values` and pass
`brand={aquaBrand}` to the native `ThemeProvider`. Set `mode` to `light` or `dark` on the
provider. Both modes use the same generated object. Regenerate when upgrading the tokens package.

A custom DTCG 2025.10 overlay can change existing Rice tokens:

```json
{
  "font-body": {"$type": "fontFamily", "$value": ["Poppins", "Inter Variable", "system-ui", "Noto Sans Arabic", "sans-serif"]},
  "font-display": {"$type": "fontFamily", "$value": ["Unbounded", "system-ui", "sans-serif"]},
  "r-field": {"$type": "dimension", "$value": {"value": 12, "unit": "px"}},
  "palette": {
    "$type": "color",
    "light": {"accent": {"$value": {"colorSpace": "srgb", "components": [0.259, 0.333, 1], "hex": "#4255ff"}}},
    "dark": {"bg": {"$value": {"colorSpace": "srgb", "components": [0.133, 0.176, 0.255], "hex": "#222d41"}}}
  },
  "density": {"comfortable": {"control-md": {"$value": {"value": 58, "unit": "px"}}}}
}
```

- Brand fonts override `font-body` and `font-display`. Keep an Arabic-capable face in the stack (yours first,
  then the rice fallback) and bundle your own font files; rice-ui bundles only Inter and JetBrains Mono.
- Untouched roles keep the active rice theme, so a brand may define only light, or only a few dark roles.
- Build it: `npx rice-tokens brand brand.tokens.json --name <brand> --out src/theme` writes:
  - `<brand>.brand.css`: `[data-brand="<brand>"]` blocks; load after `themes.css` and set `data-brand` on `<html>`;
  - `<brand>.brand.stylex.ts`: complete `createTheme` objects for the web `ThemeRoot` `brand` prop;
  - `<brand>.brand.values.ts`: the changed plain values for the native `ThemeProvider` `brand` prop.
  It prints every contrast pair the brand misses with the pair list of `design/contrast.json` (`--strict`
  exits 1). `fixtures/brands/airfvr.tokens.json` is the AirFVR product mapped as a test fixture; its contrast
  misses (bright Figma status colors used as text, light borders) are recorded in
  `src/__snapshots__/brand.test.ts.snap` as findings, not tuned.
- Library use: `buildBrand` from `@moabualruz/rice-ui-tokens/brand`, the reader from `/dtcg`.

## Standalone static skins

`rice-tokens static aurora --out public/styles` writes only `aurora.static.css`. Omit `--out` for the
current directory. Pick one sheet per page: `aurora` (docs default), `docs-aqua` (legacy docs), `atlas`
(marketing default) or `graphite`. `rice-tokens preset aqua` remains the application brand overlay.
No base sheet, fonts, scripts or layout are included. The root follows the OS unless `data-mode` is
`light` or `dark`. Use `--link`, `--link-hover`, `--action`, `--action-hover`, `--action-pressed` and
`--on-action` for interactions, not decorative accent stops. The emitter rejects unreadable states
before writing. The page supplies the rules that use those variables and the disabled state semantics.

- Text on `--bg`, `--bg-elev`, `--surface`, `--surface-raised` and `--accent-quiet`: `--fg`, `--fg-muted`, `--fg-subtle`
  and `--link` have at least 4.5:1. `--fg-subtle` differs from the CuraOS value in lightness only, because that value
  had 2.85 to 4.42:1 on the weakest surface.
- `--accent`, `--overlay-hue`, `--overlay-deep`, `--positive` and the mesh colors are decoration. Do not set text in them.
- `--disabled-fg` has 4.5:1 on `--disabled-bg`. The disabled fill equals `--bg-elev`, so it is not visible on that surface;
  WCAG 1.4.11 asks no contrast of an inactive control. Add a border where the shape must show.
- `docs-aqua`: `--link-hover`, `--action-hover` and `--action-pressed` are candidates, not approved brand values, until
  the brand owner confirms them. The sheet says so in its second comment.
- `packages/web/e2e/static-skins.spec.ts` measures text, hover, pressed and focus colors in a browser, light and dark.

```ts
import { staticCss } from '@moabualruz/rice-ui-tokens/static-css';
import { staticDefaults, staticTokens } from '@moabualruz/rice-ui-tokens/static-skins';

const sheet = staticCss(staticDefaults.marketing);
const docsLight = staticTokens(staticDefaults.docs, 'light');
```

### Export a site pair from source

Use a clean, reviewed Rice UI checkout after the pinned Node 24 build and token parity checks pass
on that exact commit. Keep it unchanged during export. Run from the root. Choose a new output
parent in a trusted existing directory outside the checkout. Even an empty existing parent is refused:

```sh
node scripts/package-static.mjs docs ../docs-export
node scripts/package-static.mjs marketing ../website-export
```

Each command claims its output parent with exclusive mkdir (0700), runs the source CLI for both skins
(never a stale dist), then renames the staged pair, root LICENSE and NOTICE bytes and manifest.json
together to the fixed rice-ui child. Leave the private parent untouched until exit. On failure a
reserved parent may remain; inspect it and choose a fresh name for retries. The v1 manifest records
Git HEAD, upstream pins and SHA-256 of each original CSS file. Review the full commit and all five
files before copying docs-export/rice-ui or website-export/rice-ui to the matching site's
src/theme/rice-ui. This does not release anything. An installed package writes the same CSS with
`rice-tokens static`, but no manifest: only a checkout can prove the commit.

### Redistributing a sheet

The CLI writes CSS only. Keep the Rice UI adaptation header, including the upstream revision and blob.
Distribute a copy of Apache License 2.0 (`LICENSE`) and include the applicable attribution notices from
Rice UI's `NOTICE` in a readable NOTICE file, accompanying documentation or the customary notices display.
Use the installed package's `LICENSE` and `NOTICE` (the repository root copies in a source checkout).
The header does not replace those obligations. Mark further modified files prominently and retain relevant
source notices. Neither pinned CuraOS source revision supplied a separate NOTICE; Rice UI's `NOTICE` names both. The package prepack step
copies the root notices; do not edit its temporary copies. Font files are not part of the emitted sheet.

## Runtime theming

- Web page: set `data-theme`, `data-mode`, `data-density` (and `data-brand`) on `<html>`; nothing else changes.
- Web subtree: `<ThemeRoot theme mode density brand paint>` from `@moabualruz/rice-ui-web` applies the
  `createTheme` objects with `stylex.props` and sets `data-rice-theme`, which the forced colors and reduced
  motion overrides also target. Storybook has toolbar switches for theme, mode, density, direction and brand
  (the brand switch shows the AirFVR fixture through `ThemeRoot`; `npm run gen:story-brand` in `packages/web`
  regenerates it).
- Native: `<ThemeProvider theme mode density brand>`; `nativeTheme(theme, mode, { density, brand })` applies the
  layers in resolver order.

## Designs drive themes: Figma and Tokens Studio

- `npx rice-tokens figma variables.json --out brand.tokens.json --map mapping.json` converts a saved Figma REST
  response of `GET /v1/files/:key/variables/local` (Enterprise plans, scope `file_variables:read`). The mapping
  places collections and modes: `{"modes": {"Color": {"Light": ["palette", "light"], "Dark": ["palette",
  "dark"]}}, "sources": ["Primitives"]}`; a source collection lands in a never emitted group the aliases resolve
  through. COLOR, FLOAT (dimension by scope, font weight, number) and STRING with the FONT_FAMILY scope import;
  anything else throws with the variable name.
- `npx rice-tokens tokens-studio tokens.json --out dir` converts a Tokens Studio file (legacy or DTCG format):
  each set becomes a DTCG file and `$themes` becomes `tokens.resolver.json` (sets marked source form the base
  set, each theme group a modifier). Math expressions and composite types throw.
- The importer runs offline on a saved file. Its fixtures (`fixtures/figma`, `fixtures/tokens-studio`) are written
  from the documented schemas, not from a live export.

## Ownership

Today the design owner is still Rice Observe `docs/design/od/unified/tokens.css`; the DTCG files were converted
from rice-ui's copy of it (see `docs/ORIGIN.md`) and edits made there are copied here by hand.
`scripts/diff-observe-tokens.sh <observe-checkout>` prints the drift between Observe's file and the generated
`src/themes.css` (read-only, manual, it never edits either; numbers compare without trailing zeros; add
`--strict` to exit 1 on drift in Observe-owned roles). Once Observe adopts these packages
(rice-observe-family-v1 issue 12) the DTCG files are the sole source and Observe's copy is deleted.
Until then any rice-ui-only edit to an Observe-owned value must be reported to Observe; the three so far are:

- `--cat-4` in observatory light, `oklch(0.680 0.150 132)` to `oklch(0.640 0.150 132)`;
- `--cat-3` in atelier light, `oklch(0.700 0.140 85)` to `oklch(0.650 0.140 85)`;
- `--font-body` gains `"Noto Sans Arabic", "Geeza Pro", Tahoma` before `sans-serif` (Arabic fallback, 2026-11-28).

Both chart series were under 3:1 against the surface (2.68 and 2.62) and failed the contrast gate below.
Every other new role is additive.

## Gates

- Contrast: the pair list lives in `design/contrast.json` (groups of `kind foreground background [over
  backdrop]` strings). `src/contrast.test.ts` measures every pair in all six combinations: text 4.5:1, large
  text and non-text marks (borders, focus ring, status marks, chart series) 3:1, translucent colors composited
  over their backdrop first. A failure names the theme, mode and pair; a negative control with a lowered value
  proves the gate can fail. Add a pair for every new foreground and background combination a component ships.
  `rice-tokens brand` runs the same list on a brand.
- Forced colors: `@media (forced-colors: active)` maps the focus ring, borders and status marks to system
  colors (from `design/tokens/mode/forced-colors.tokens.json`) and `design/base.css` gives controls a real border
  (the UA drops box-shadow). Playwright emulation in `packages/web/e2e/forced-colors.spec.ts` shows a visible
  focus ring on Button, Dialog and DataTable.
- Reduced motion: under `prefers-reduced-motion` the `--dur-*` tokens resolve to `0ms` and transitions and
  animations are zeroed. React Native: `ThemeProvider` reads `AccessibilityInfo` and exposes
  `useReduceMotion()`; the theme's durations are `0` while it is on.
- Color is never the only carrier: `src/tones.ts` gives each tone (success, info, warn, danger, neutral,
  stale, unknown, partial) a glyph and shape; the web `Badge` renders it.
- Fonts: Inter and JetBrains Mono (OFL-1.1) are bundled under `design/fonts` with their license files;
  `src/contract.test.ts` fails on any remote font URL or `@import url(http`.
