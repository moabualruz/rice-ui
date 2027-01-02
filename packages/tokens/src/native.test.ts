import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

import { CONTRAST, DESIGN, OUT_CSS, OUT_TS, RESOLVER, readFrom, riceResolver } from '../scripts/gen-tokens.ts';
import { buildBrand } from './brand.ts';
import { type BrandValues, NATIVE_TARGET_MIN, type NativePlatform, nativeTheme, oklchToRgba, toNative } from './native.ts';
import { densities, scales, type ThemeMode, type ThemeName, themes } from './values.ts';

const camel = (name: string) => name.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
const THEMES = Object.keys(themes) as ThemeName[];
const MODES: ThemeMode[] = ['dark', 'light'];

// declarations reads the custom properties of the rule(s) whose selector matches, from the CSS the web build ships.
function cssBlock(css: string, selector: RegExp): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!selector.test(m[1].replace(/\/\*[\s\S]*?\*\//g, '').trim())) continue;
    for (const d of m[2].replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)) out[camel(d[1])] = d[2].trim();
  }
  return out;
}

const themesCss = readFileSync(OUT_CSS, 'utf8');
const stylexTs = readFileSync(OUT_TS, 'utf8');
const px = (v: string) => (/^-?\d+(\.\d+)?(px|ms)?$/.test(v) ? Number.parseFloat(v) : v);

describe('web and native token outputs come from the same values', () => {
  test('every StyleX variable name is a key of the native style object, and the reverse', () => {
    const stylexNames = [...stylexTs.split('export const scale')[0].matchAll(/^ {2}(\w+): 'var\(--/gm)].map((m) => m[1]).sort();
    const native = Object.keys(nativeTheme('observatory', 'dark')).sort();
    expect(stylexNames.length).toBeGreaterThan(70);
    expect(native).toEqual(stylexNames);
  });

  test('the scales in themes.css :root equal the native scales value for value', () => {
    // The scales are the first :root block; media queries after it override a few for reduced motion.
    const root = cssBlock(themesCss.split('@media')[0], /^:root$/);
    for (const [k, v] of Object.entries(scales)) expect(px(root[k] ?? ''), k).toEqual(v);
    for (const theme of THEMES) for (const mode of MODES) expect(nativeTheme(theme, mode).fs2).toBe(14);
  });

  test.each(THEMES.flatMap((theme) => MODES.map((mode) => [theme, mode] as const)))('%s %s: each role in themes.css maps to the native style value', (theme, mode) => {
    const dark = cssBlock(themesCss, new RegExp(`^\\[data-theme="${theme}"\\](?!\\[data-mode)`));
    const light = cssBlock(themesCss, new RegExp(`^\\[data-theme="${theme}"\\]\\[data-mode="light"\\]`));
    const css = mode === 'dark' ? dark : { ...dark, ...light };
    const native = nativeTheme(theme, mode) as unknown as Record<string, string | number>;
    expect(Object.keys(css).length).toBeGreaterThanOrEqual(30);
    const fontDisplay = { observatory: 'Avenir Next', atelier: 'Iowan Old Style', terminal: 'ui-monospace' } as const;
    for (const [k, v] of Object.entries(css)) expect(native[k], `${theme}/${mode}/${k}`).toEqual(k === 'fontDisplay' ? fontDisplay[theme] : toNative(px(v)));
  });
});

describe('native font roles resolve to the first family', () => {
  test('base font roles are unquoted single families while other roles keep their CSS stacks', () => {
    const t = nativeTheme('observatory', 'dark');
    expect(t.fontBody).toBe('Inter Variable');
    expect(t.fontMono).toBe('JetBrains Mono Variable');
    expect(t.fontDisplay).toBe('Avenir Next');
    expect(t.avatarFont).toBe('Inter Variable');
    expect(t.fontArabic).toBe(scales.fontArabic);
    expect(nativeTheme('atelier', 'light').fontDisplay).toBe('Iowan Old Style');
    expect(nativeTheme('terminal', 'dark').fontDisplay).toBe('ui-monospace');
    expect(scales.fontBody).toMatch(/^"Inter Variable",/);
    expect(themes.terminal.light.fontDisplay).toMatch(/^ui-monospace,/);
  });

  test('a quoted first family keeps its comma and spaces', () => {
    const brand: BrandValues = {
      name: 'probe',
      scales: {
        fontBody: '"Acme, Sans Display", "Other, Family", sans-serif',
        fontMono: 'JetBrains Mono, monospace',
        avatarFont: "'Avatar, Face', sans-serif",
      },
      themes: { observatory: { light: { fontDisplay: '"Display, Serif", Georgia, serif' } } },
      densities: {},
    };
    const t = nativeTheme('observatory', 'light', { brand });
    expect(t.fontBody).toBe('Acme, Sans Display');
    expect(t.fontDisplay).toBe('Display, Serif');
    expect(t.fontMono).toBe('JetBrains Mono');
    expect(t.avatarFont).toBe('Avatar, Face');
    expect(t.fontArabic).toBe(scales.fontArabic);
  });

  test('Aqua resolves to Inter and the AirFVR avatar resolves to Unbounded', () => {
    const contrast = JSON.parse(readFileSync(CONTRAST, 'utf8'));
    const preset = (slug: 'aqua' | 'airfvr') =>
      buildBrand(riceResolver(), readFrom(DESIGN), slug, JSON.parse(readFileSync(join(DESIGN, 'brands', `${slug}.tokens.json`), 'utf8')), contrast);
    const aqua = nativeTheme('observatory', 'dark', { brand: preset('aqua').values });
    expect(aqua.fontBody).toBe('Inter');
    expect(aqua.fontMono).toBe('JetBrains Mono');
    expect(aqua.avatarFont).toBe('Inter');
    const airfvr = nativeTheme('observatory', 'light', { brand: preset('airfvr').values });
    expect(airfvr.fontBody).toBe('Poppins');
    expect(airfvr.fontDisplay).toBe('Unbounded');
    expect(airfvr.avatarFont).toBe('Unbounded');
  });
});

describe('oklch conversion for React Native', () => {
  test('known colors', () => {
    expect(toNative('oklch(0.6 0.1 -30)')).toBe(oklchToRgba('oklch(0.6 0.1 330)'));
    expect(oklchToRgba('oklch(1 0 0)')).toBe('rgba(255, 255, 255, 1)');
    expect(oklchToRgba('oklch(0 0 0)')).toBe('rgba(0, 0, 0, 1)');
    expect(oklchToRgba('oklch(0.5 0 0)')).toBe('rgba(99, 99, 99, 1)');
    expect(oklchToRgba('oklch(0.790 0.150 155 / 0.14)')).toMatch(/^rgba\(\d+, \d+, \d+, 0\.14\)$/);
  });

  test('colors inside a shadow string convert and lengths stay', () => {
    expect(toNative('0 1px 2px oklch(1 0 0 / 0.5)')).toBe('0 1px 2px rgba(255, 255, 255, 0.5)');
    expect(toNative(14)).toBe(14);
  });

  test('a non-oklch value is rejected by the converter', () => {
    expect(() => oklchToRgba('#fff')).toThrow(/not an oklch/);
  });

  test('no oklch() survives in any native theme', () => {
    for (const theme of THEMES) for (const mode of MODES) expect(JSON.stringify(nativeTheme(theme, mode))).not.toContain('oklch');
  });

  test('the resolver exists next to the outputs', () => {
    expect(JSON.parse(readFileSync(RESOLVER, 'utf8')).version).toBe('2025.10');
  });
});

describe('density and brand on native', () => {
  test('the density option swaps the control sizes and target floor; comfortable is the default', () => {
    expect(nativeTheme('observatory', 'dark').controlMd).toBe(44);
    const compact = nativeTheme('observatory', 'dark', { density: 'compact' });
    expect(compact.controlMd).toBe(densities.compact.controlMd);
    // The web compact floor (24 px) never reaches native: the platform floor wins.
    expect(compact.targetMin).toBe(NATIVE_TARGET_MIN.android);
    const css = cssBlock(themesCss, /^\[data-density="compact"\]$/);
    for (const [k, v] of Object.entries(css)) if (k !== 'targetMin') expect(compact[k as keyof typeof compact], k).toEqual(px(v));
  });

  test('a brand overlays scales, the role map of the active theme and mode, and the density, in resolver order', () => {
    const brand: BrandValues = {
      name: 'probe',
      scales: { rAction: 8, controlMd: 99 },
      themes: { terminal: { light: { accent: '#4255ff', bg: 'oklch(1 0 0)' } } },
      densities: { comfortable: { controlMd: 58 } },
    };
    const branded = nativeTheme('terminal', 'light', { brand });
    expect(branded.rAction).toBe(8);
    expect(branded.accent).toBe('#4255ff');
    expect(branded.bg).toBe('rgba(255, 255, 255, 1)');
    expect(branded.controlMd).toBe(58);
    expect(nativeTheme('terminal', 'dark', { brand }).accent).toBe(toNative(themes.terminal.dark.accent));
    expect(nativeTheme('terminal', 'light', { brand, density: 'compact' }).controlMd).toBe(34);
  });
});

describe('native touch target floor', () => {
  // iOS Human Interface Guidelines: 44 pt; Android Material: 48 dp. The web compact density (24 px, WCAG 2.2 minimum) and a
  // brand must never lower a native target below them.
  const platforms = Object.keys(NATIVE_TARGET_MIN) as NativePlatform[];
  const lowering: BrandValues = { name: 'tiny', scales: { targetMin: 10 }, themes: {}, densities: { comfortable: { targetMin: 12 }, compact: { targetMin: 16 } } };

  test('rem dimensions use the native 16-point root and malformed floors cannot produce NaN', () => {
    const brand = { name: 'rem', scales: { rAction: '0.5rem' }, themes: {}, densities: { compact: { targetMin: '3.5rem' } } };
    const result = nativeTheme('observatory', 'light', { brand, density: 'compact' });
    expect(result.rAction).toBe(8);
    expect(result.targetMin).toBe(56);
    brand.densities.compact.targetMin = 'invalid';
    expect(() => nativeTheme('observatory', 'light', { brand, density: 'compact' })).toThrow(/targetMin/);
  });

  test('the floors are the platform guidance values', () => {
    expect(NATIVE_TARGET_MIN).toEqual({ ios: 44, android: 48 });
  });

  test('no native density, theme, mode or brand goes below the platform floor; android is the default', () => {
    for (const platform of platforms)
      for (const density of Object.keys(densities) as (keyof typeof densities)[])
        for (const theme of THEMES)
          for (const mode of MODES)
            for (const brand of [undefined, lowering]) {
              const value = nativeTheme(theme, mode, { density, brand, platform }).targetMin;
              expect(value, `${platform} ${density} ${theme} ${mode} ${brand?.name ?? 'rice'}`).toBeGreaterThanOrEqual(NATIVE_TARGET_MIN[platform]);
            }
    expect(nativeTheme('observatory', 'dark', { density: 'compact' }).targetMin).toBe(48);
    expect(nativeTheme('observatory', 'dark', { density: 'compact', platform: 'ios' }).targetMin).toBe(44);
  });

  test('a floor above the platform value is kept, and the web compact value stays 24', () => {
    const large: BrandValues = { name: 'large', scales: {}, themes: {}, densities: { comfortable: { targetMin: 58 } } };
    expect(nativeTheme('observatory', 'dark', { brand: large, platform: 'ios' }).targetMin).toBe(58);
    expect(densities.compact.targetMin).toBe(24);
  });
});
