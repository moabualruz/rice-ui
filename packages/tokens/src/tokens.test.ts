import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

import { BASE_CSS, FONT_FILES, FONTS_DIR, fontSource, generate, OUT_CSS, OUT_THEMES, OUT_TS, OUT_VALUES, riceModel } from '../scripts/gen-tokens.ts';
import { plainValues, rolesOf } from './emit.ts';
import { densities, scales, themes } from './values.ts';

const m = riceModel();
const baseCss = readFileSync(BASE_CSS, 'utf8');
const themesCss = readFileSync(OUT_CSS, 'utf8');
// ruleBody is the body of the first rule whose selector list equals the given one.
const ruleBody = (selector: string) => [...themesCss.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((r) => r[1].trim() === selector)?.[2] ?? '';

describe('tokens are generated from the DTCG source (design/rice.resolver.json)', () => {
  test('the committed themes.css, tokens.stylex.ts, stylex-themes.ts and values.ts are what the generator makes (run npm run gen)', () => {
    const out = generate(m);
    expect(readFileSync(OUT_CSS, 'utf8')).toBe(out.themesCss);
    expect(readFileSync(OUT_TS, 'utf8')).toBe(out.tokensTs);
    expect(readFileSync(OUT_THEMES, 'utf8')).toBe(out.themesTs);
    expect(readFileSync(OUT_VALUES, 'utf8')).toBe(out.valuesTs);
  });

  test('the design ships the npm fonts it names, byte for byte, so text measures the same on every OS', () => {
    for (const [pkg, from, to] of FONT_FILES) expect(readFileSync(join(FONTS_DIR, to)).equals(readFileSync(fontSource(pkg, from))), to).toBe(true);
    for (const f of baseCss.matchAll(/url\(fonts\/([^)]+)\)/g))
      expect(
        FONT_FILES.map((x) => x[2]),
        f[1],
      ).toContain(f[1]);
    expect(themesCss).toMatch(/--font-body: "Inter Variable", system-ui/);
    expect(themesCss).toMatch(/--font-mono: "JetBrains Mono Variable", ui-monospace/);
  });

  test('every scale is carried over, and the new roles exist: radius roles, z-index roles, control sizes, target floor, Arabic fallback', () => {
    for (const n of [
      'font-body',
      'font-mono',
      'font-display',
      'fs-0',
      'fs-6',
      'lh-body',
      'fw-announce',
      'track-caps',
      'sp-1',
      'sp-11',
      'r-xs',
      'r-pill',
      'ease-out',
      'dur-drawer',
      'top-h',
      'rail-w',
      'drawer-w',
      'font-arabic',
      'r-action',
      'r-field',
      'r-surface',
      'r-bar',
      'z-base',
      'z-raised',
      'z-sticky',
      'z-drawer',
      'z-overlay',
      'z-toast',
      'z-inspect',
      'control-sm',
      'control-md',
      'control-lg',
      'target-min',
    ])
      expect(m.names).toContain(n);
    expect(scales.fontBody).toMatch(/"Noto Sans Arabic"/);
    expect(scales.fontArabic).toMatch(/^"Noto Sans Arabic"/);
  });

  test('the radius roles alias the scale, so a brand changes one role without touching the scale', () => {
    expect(scales.rAction).toBe(scales.rMd);
    expect(scales.rSurface).toBe(scales.rLg);
    expect(scales.rBar).toBe(scales.rXl);
  });

  test('all six theme and mode blocks declare every colour role, shadow and scrim', () => {
    const { roles } = rolesOf(m);
    expect(roles).toEqual(expect.arrayContaining(['bg', 'surface-sunk', 'fg-3', 'accent-text', 'focus', 'info-soft', 'cat-5', 'shadow-1', 'shadow-3', 'scrim']));
    for (const theme of m.themes)
      for (const selector of [
        theme === 'observatory' ? `[data-theme="${theme}"], :root:not([data-theme])` : `[data-theme="${theme}"]`,
        theme === 'observatory' ? `[data-theme="${theme}"][data-mode="light"], :root:not([data-theme])[data-mode="light"]` : `[data-theme="${theme}"][data-mode="light"]`,
      ]) {
        const body = ruleBody(selector);
        expect(body, selector).not.toBe('');
        for (const role of roles) expect(body, `${selector} --${role}`).toContain(`--${role}:`);
      }
  });

  test('a theme that overrides a scale (the display font) declares it in its dark block, which light inherits', () => {
    expect(m.themed).toEqual(['font-display']);
    const atelier = ruleBody('[data-theme="atelier"]');
    expect(atelier).toMatch(/--font-display: "Iowan Old Style"/);
  });

  test('density blocks switch the control sizes and the target floor; comfortable is the :root default', () => {
    const root = themesCss.match(/^:root \{([^}]*)\}/m)?.[1] ?? '';
    expect(root).toMatch(/--control-md: 44px;/);
    expect(root).toMatch(/--target-min: 44px;/);
    expect(themesCss).toMatch(/\[data-density="compact"\] \{\n {2}--control-sm: 28px;\n {2}--control-md: 34px;\n {2}--control-lg: 40px;\n {2}--target-min: 24px;\n\}/);
    expect(themesCss).toMatch(/\[data-density="comfortable"\] \{/);
  });

  test('everything sits in the lowest layer, ro-base: the variable blocks, then base.css, then the important overrides', () => {
    const layer = themesCss.indexOf('@layer ro-base {');
    expect(themesCss.slice(0, layer)).not.toMatch(/[{}]/);
    expect(themesCss.trimEnd().endsWith('}')).toBe(true);
    expect(themesCss.indexOf('[data-density="compact"]')).toBeLessThan(themesCss.indexOf('@font-face'));
    expect(themesCss.indexOf('@font-face')).toBeLessThan(themesCss.indexOf('Reduced motion (variables)'));
    expect(themesCss.slice(layer)).toContain(baseCss.trimEnd().replaceAll('url(fonts/', 'url(../design/fonts/'));
    expect(themesCss.slice(layer)).toMatch(/url\(\.\.\/design\/fonts\/inter-latin-wght-normal\.woff2\)/);
  });

  test('the StyleX module names every token as var(--name) and defines the three createTheme groups with literal names and no defaults', () => {
    const ts = readFileSync(OUT_TS, 'utf8');
    for (const n of m.names) expect(ts).toContain(`'var(--${n})'`);
    const { palette, density, fixed } = rolesOf(m);
    expect(palette.length + density.length + fixed.length).toBe(m.names.length);
    expect(ts).toMatch(/export const scale = stylex\.defineVars\(\{\n {2}"--font-body":/);
    expect(ts).toMatch(/export const palette = stylex\.defineVars\(\{\n {2}"--font-display":/);
    expect(ts).toMatch(/export const density = stylex\.defineVars\(\{\n {2}"--control-sm": \{ default: null as unknown as string \},/);
    // No defaults: StyleX must emit no rule that competes with the data attributes.
    expect(ts.split('export const scale')[1]).not.toMatch(/: "[^"]*",/);
  });

  test('scaleTheme resets every fixed token to its base CSS value', () => {
    const ts = readFileSync(OUT_THEMES, 'utf8');
    const { fixed } = rolesOf(m);
    expect(ts).toContain("import { density, palette, scale } from './tokens.stylex';");
    const start = ts.indexOf('export const scaleTheme = stylex.createTheme(scale, {');
    expect(start).toBeGreaterThanOrEqual(0);
    const scaleTheme = ts.slice(start).split('});')[0];
    expect(scaleTheme.match(/^ {2}"--[^"]+":/gm) ?? []).toHaveLength(fixed.length);
    const root = themesCss.match(/^:root \{([^}]*)\}/m)?.[1] ?? '';
    for (const n of fixed) {
      const value = root.match(new RegExp(`--${n}: ([^;]+);`))?.[1];
      expect(value, n).toBeDefined();
      expect(scaleTheme, n).toContain(`"--${n}": ${JSON.stringify(value)},`);
    }
  });

  test('stylex-themes.ts holds one complete createTheme per theme and mode and per density', () => {
    const ts = readFileSync(OUT_THEMES, 'utf8');
    expect(ts.match(/stylex\.createTheme\(palette, \{/g)).toHaveLength(6);
    expect(ts.match(/stylex\.createTheme\(density, \{/g)).toHaveLength(2);
    const { palette } = rolesOf(m);
    const atelierLight = ts.slice(ts.indexOf('const riceAtelierLight')).split('});')[0];
    for (const n of palette) expect(atelierLight, n).toContain(`"--${n}":`);
    expect(ts).toMatch(/"atelier": \{ dark: riceAtelierDark, light: riceAtelierLight \}/);
  });
});

describe('the plain values for React Native', () => {
  test('lengths and times are numbers, and everything else keeps its authored string', () => {
    expect(scales.sp6).toBe(16);
    expect(scales.fs2).toBe(14);
    expect(scales.durFast).toBe(150);
    expect(scales.lhBody).toBe(1.55);
    expect(scales.fwEmph).toBe(520);
    expect(scales.trackCaps).toBe('0.08em');
    expect(scales.measure).toBe('68ch');
    expect(scales.zOverlay).toBe(50);
    expect(scales.fontBody).toMatch(/^"Inter Variable"/);
  });

  test('every theme and mode is a complete role map with the same keys', () => {
    const keys = Object.keys(themes.observatory.dark).sort();
    expect(Object.keys(themes)).toEqual(['observatory', 'atelier', 'terminal']);
    for (const [theme, modes] of Object.entries(themes)) for (const mode of ['dark', 'light'] as const) expect(Object.keys(modes[mode]).sort(), `${theme} ${mode}`).toEqual(keys);
    expect(keys).toEqual(expect.arrayContaining(['bg', 'fg', 'accent', 'accentHover', 'accentPressed', 'danger', 'cat1', 'shadow3', 'scrim', 'fontDisplay']));
  });

  test('light differs from dark, and a theme keeps its own display font in both modes', () => {
    expect(themes.observatory.dark.bg).toBe('oklch(0.17 0.012 232)');
    expect(themes.observatory.light.bg).toBe('oklch(0.972 0.005 220)');
    expect(themes.atelier.light.fontDisplay).toBe(themes.atelier.dark.fontDisplay);
    expect(themes.atelier.dark.fontDisplay).not.toBe(themes.observatory.dark.fontDisplay);
  });

  test('densities carry the control sizes; the default density equals the scales', () => {
    expect(Object.keys(densities)).toEqual(['comfortable', 'compact']);
    expect(densities.compact).toEqual({ controlSm: 28, controlMd: 34, controlLg: 40, targetMin: 24 });
    for (const [k, v] of Object.entries(densities.comfortable)) expect(scales[k as keyof typeof scales], k).toBe(v);
  });
});

describe('platform-scoped native values', () => {
  test('the density tokens carry the native touch floors in the platforms extension, and values.ts emits them', () => {
    const m = riceModel();
    for (const d of ['comfortable', 'compact']) {
      expect(m.density[d]['target-min'].extensions.platforms).toEqual({ ios: { value: 44, unit: 'px' }, android: { value: 48, unit: 'px' } });
      expect(plainValues(m).platforms[d]).toEqual({ ios: { targetMin: 44 }, android: { targetMin: 48 } });
    }
    expect(readFileSync(OUT_VALUES, 'utf8')).toContain('export const platforms = {');
    // The web CSS keeps the density value: 24 px compact.
    expect(readFileSync(OUT_CSS, 'utf8')).toMatch(/\[data-density="compact"\] \{[^}]*--target-min: 24px;/);
  });

  test('a malformed platforms extension fails loudly', () => {
    const m = riceModel();
    const token = m.density.compact['target-min'];
    const at = (platforms: unknown) => ({ ...m, density: { ...m.density, compact: { ...m.density.compact, 'target-min': { ...token, extensions: { platforms } } } } }) as typeof m;
    expect(() => plainValues(at([1]))).toThrow(/platforms must be an object/);
    expect(() => plainValues(at({ ios: { value: 44, unit: 'rem' } }))).toThrow(/platforms.ios must be a px dimension/);
    expect(() => plainValues(at({ ios: 44 }))).toThrow(/platforms.ios must be a px dimension/);
  });
});
