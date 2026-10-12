// gen-tokens generates the design tokens from the one design owner, design/tokens.css (copied from
// Rice Observe docs/design/od/unified/tokens.css, see docs/ORIGIN.md at the repository root):
//
//   src/themes.css        the :root scales, the six [data-theme][data-mode] role blocks and the base
//                         element rules, verbatim, inside the lowest cascade layer so every StyleX rule
//                         wins over them;
//   src/tokens.stylex.ts  one StyleX defineConsts object naming every custom property as var(--name),
//                         so components get typed token names and the theme switches by the <html>
//                         attributes alone (no class to apply, no first-paint flash);
//   src/values.ts         the same tokens as plain TypeScript values for React Native and any other
//                         consumer without CSS custom properties: the shared scales, and one flat
//                         role map per theme and mode.
//
// Run `npm run gen` after editing design/tokens.css; tokens.test.ts fails while the outputs drift.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
export const SOURCE = join(here, '../design/tokens.css');
export const OUT_CSS = join(here, '../src/themes.css');
export const OUT_TS = join(here, '../src/tokens.stylex.ts');
export const OUT_VALUES = join(here, '../src/values.ts');
export const FONTS_DIR = join(here, '../design/fonts');
// The latin variable woff2 files, from the npm packages (devDependencies) into the design folder.
export const FONT_FILES = [
  ['@fontsource-variable/inter', 'files/inter-latin-wght-normal.woff2', 'inter-latin-wght-normal.woff2'],
  ['@fontsource-variable/jetbrains-mono', 'files/jetbrains-mono-latin-wght-normal.woff2', 'jetbrains-mono-latin-wght-normal.woff2'],
  // OFL-1.1 asks the license to travel with the fonts.
  ['@fontsource-variable/inter', 'LICENSE', 'LICENSE-inter.txt'],
  ['@fontsource-variable/jetbrains-mono', 'LICENSE', 'LICENSE-jetbrains-mono.txt'],
];

// fontSource is the installed npm file a design font is copied from, wherever npm hoisted the package.
export const fontSource = (pkg, from) => join(dirname(require.resolve(`${pkg}/package.json`)), from);

const SHELL = '/* ================= SHELL';
const THEMES = ['observatory', 'atelier', 'terminal'];
const camel = (name) => name.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());

// blocks lists every rule whose body declares custom properties: selector and property names.
export function blocks(css) {
  const out = [];
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const props = [...m[2].matchAll(/--([a-z0-9-]+)\s*:/g)].map((p) => p[1]);
    if (props.length) out.push({ selector: m[1].replace(/\/\*[\s\S]*?\*\//g, '').trim(), props });
  }
  return out;
}

// declarations reads a rule body's custom properties as [name, value] pairs, comments dropped. Values
// hold no semicolon, so a split on the semicolon is exact for this stylesheet.
function declarations(body) {
  const out = [];
  for (const part of body.replace(/\/\*[\s\S]*?\*\//g, '').split(';')) {
    const m = part.match(/^\s*--([a-z0-9-]+)\s*:\s*([\s\S]+?)\s*$/);
    if (m) out.push([m[1], m[2]]);
  }
  return out;
}

// plain turns a CSS length or time into a number (px and ms) so native code can use it as is; any other
// value (colours, font stacks, easing, shadows, ch and em measures) stays the authored string.
const plain = (value) => {
  const m = value.match(/^(-?\d+(?:\.\d+)?)(px|ms)?$/);
  return m ? Number(m[1]) : value;
};

// values builds the plain token tables from the stylesheet: scales from :root, and themes[theme][mode]
// from the dark block (the default, which also carries a theme's own overrides such as its display
// font) overlaid by the light block.
export function values(css) {
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].replace(/\/\*[\s\S]*?\*\//g, '').trim(), body: m[2] }));
  const root = rules.find((r) => r.selector === ':root');
  if (!root) throw new Error('tokens.css: no :root block');
  const scales = Object.fromEntries(declarations(root.body).map(([n, v]) => [camel(n), plain(v)]));
  const found = THEMES.map((theme) => {
    const dark = rules.find((r) => r.selector.startsWith(`[data-theme="${theme}"]`) && !r.selector.includes('data-mode'));
    const light = rules.find((r) => r.selector === `[data-theme="${theme}"][data-mode="light"]`);
    if (!dark || !light) throw new Error(`tokens.css: theme ${theme} needs a dark and a light block`);
    const own = (r) => Object.fromEntries(declarations(r.body).map(([n, v]) => [camel(n), plain(v)]));
    return { theme, dark: own(dark), light: own(light) };
  });
  // A scale token some theme overrides (the display font) is part of every theme's map, defaulting to the scale.
  const overridden = [...new Set(found.flatMap((f) => Object.keys(f.dark)).filter((k) => k in scales))];
  const defaults = Object.fromEntries(overridden.map((k) => [k, scales[k]]));
  const themes = {};
  for (const { theme, dark, light } of found) {
    const base = { ...defaults, ...dark };
    themes[theme] = { dark: base, light: { ...base, ...light } };
  }
  return { scales, themes };
}

export function generate(css) {
  const cut = css.indexOf(SHELL);
  if (cut < 0) throw new Error('tokens.css: no SHELL section marker');
  const motion = css.match(/@media \(prefers-reduced-motion: reduce\) \{[\s\S]*?\n\}/);
  if (!motion) throw new Error('tokens.css: no reduced-motion block');
  const forced = css.match(/@media \(forced-colors: active\) \{[\s\S]*?\n\}/);
  if (!forced) throw new Error('tokens.css: no forced-colors block');
  // The mocks load fonts/ beside tokens.css; Vite resolves the same files from src/ through ../design/fonts.
  const base = css.slice(0, cut).trimEnd().replaceAll('url(fonts/', 'url(../design/fonts/');
  const themesCss =
    '/* GENERATED by scripts/gen-tokens.mjs from design/tokens.css. Do not edit. */\n' +
    '/* The lowest cascade layer: every StyleX rule (its own layers) wins over these base rules. */\n' +
    `@layer ro-base {\n${base}\n\n${motion[0]}\n\n${forced[0]}\n}\n`;

  const names = [...new Set(blocks(base).flatMap((b) => b.props))];
  const tokensTs =
    '// GENERATED by scripts/gen-tokens.mjs from design/tokens.css. Do not edit.\n' +
    '// Every design token as var(--name): the values live in themes.css, switched by the data-theme and\n' +
    '// data-mode attributes on <html>, so components never carry a literal colour, size or duration.\n' +
    "import * as stylex from '@stylexjs/stylex';\n\n" +
    'export const t = stylex.defineConsts({\n' +
    names.map((n) => `  ${camel(n)}: 'var(--${n})',`).join('\n') +
    '\n});\n';

  const { scales, themes } = values(css);
  const valuesTs =
    '// GENERATED by scripts/gen-tokens.mjs from design/tokens.css. Do not edit.\n' +
    '// The design tokens as plain values for React Native and other consumers without CSS custom properties.\n' +
    '// Lengths (px) and times (ms) are numbers; colours stay the authored OKLCH strings, so a runtime without\n' +
    '// oklch() support converts them once at load. themes[theme][mode] is a complete role map.\n\n' +
    `export const scales = ${JSON.stringify(scales, null, 2)} as const;\n\n` +
    `export const themes = ${JSON.stringify(themes, null, 2)} as const;\n\n` +
    'export type ThemeName = keyof typeof themes;\n' +
    "export type ThemeMode = 'dark' | 'light';\n" +
    'export type ThemeRoles = (typeof themes)[ThemeName][ThemeMode];\n';
  return { themesCss, tokensTs, valuesTs, names };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { themesCss, tokensTs, valuesTs, names } = generate(readFileSync(SOURCE, 'utf8'));
  writeFileSync(OUT_CSS, themesCss);
  writeFileSync(OUT_TS, tokensTs);
  writeFileSync(OUT_VALUES, valuesTs);
  mkdirSync(FONTS_DIR, { recursive: true });
  for (const [pkg, from, to] of FONT_FILES) copyFileSync(fontSource(pkg, from), join(FONTS_DIR, to));
  console.log(`gen-tokens: ${names.length} tokens`);
}
