// gen-tokens generates the design tokens from the one source, the W3C DTCG 2025.10 files under design/ (the
// resolver design/rice.resolver.json names them; the scales and palettes were copied from Rice Observe
// docs/design/od/unified/tokens.css, see docs/ORIGIN.md at the repository root), plus the hand-written
// design/base.css (font faces, element rules and the shell, which the format cannot express):
//
//   src/themes.css        the custom property blocks and base.css (see src/emit.ts for the cascade layout);
//   src/tokens.stylex.ts  `t` (StyleX defineConsts of var(--name)) and the scale, palette and density
//                         defineVars groups for stylex.createTheme;
//   src/stylex-themes.ts  createTheme objects for every theme, mode and density;
//   src/values.ts         the same tokens as plain TypeScript values for React Native.
//
// Run `npm run gen` (or `npm run gen:tokens` at the root) after editing design/; tokens.test.ts fails while the
// outputs drift.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { type Json, type Model, model, type ResolverDocument } from '../src/dtcg.ts';
import { stylexThemes, themesCss, tokensStylex, valuesTs } from '../src/emit.ts';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
export const DESIGN = join(here, '../design');
export const RESOLVER = join(DESIGN, 'rice.resolver.json');
export const BASE_CSS = join(DESIGN, 'base.css');
export const CONTRAST = join(DESIGN, 'contrast.json');
export const OUT_CSS = join(here, '../src/themes.css');
export const OUT_TS = join(here, '../src/tokens.stylex.ts');
export const OUT_THEMES = join(here, '../src/stylex-themes.ts');
export const OUT_VALUES = join(here, '../src/values.ts');
export const FONTS_DIR = join(DESIGN, 'fonts');
// The latin variable woff2 files, from the npm packages (devDependencies) into the design folder.
export const FONT_FILES: [pkg: string, from: string, to: string][] = [
  ['@fontsource-variable/inter', 'files/inter-latin-wght-normal.woff2', 'inter-latin-wght-normal.woff2'],
  ['@fontsource-variable/jetbrains-mono', 'files/jetbrains-mono-latin-wght-normal.woff2', 'jetbrains-mono-latin-wght-normal.woff2'],
  // OFL-1.1 asks the license to travel with the fonts.
  ['@fontsource-variable/inter', 'LICENSE', 'LICENSE-inter.txt'],
  ['@fontsource-variable/jetbrains-mono', 'LICENSE', 'LICENSE-jetbrains-mono.txt'],
];

// fontSource is the installed npm file a design font is copied from, wherever npm hoisted the package.
export const fontSource = (pkg: string, from: string) => join(dirname(require.resolve(`${pkg}/package.json`)), from);

// readFrom returns a resolver reader for files relative to a directory.
export const readFrom =
  (dir: string) =>
  (ref: string): Json =>
    JSON.parse(readFileSync(join(dir, ref), 'utf8'));

export const riceResolver = (): ResolverDocument => JSON.parse(readFileSync(RESOLVER, 'utf8'));

export function riceModel(): Model {
  return model(riceResolver(), readFrom(DESIGN));
}

export function generate(m: Model = riceModel(), baseCss = readFileSync(BASE_CSS, 'utf8')) {
  return { themesCss: themesCss(m, baseCss), tokensTs: tokensStylex(m), themesTs: stylexThemes(m), valuesTs: valuesTs(m), names: m.names };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = generate();
  writeFileSync(OUT_CSS, out.themesCss);
  writeFileSync(OUT_TS, out.tokensTs);
  writeFileSync(OUT_THEMES, out.themesTs);
  writeFileSync(OUT_VALUES, out.valuesTs);
  mkdirSync(FONTS_DIR, { recursive: true });
  for (const [pkg, from, to] of FONT_FILES) copyFileSync(fontSource(pkg, from), join(FONTS_DIR, to));
  console.log(`gen-tokens: ${out.names.length} tokens`);
}
