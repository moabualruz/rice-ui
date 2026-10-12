import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { OUT_CSS, OUT_TS, SOURCE } from '../scripts/gen-tokens.mjs';
import { nativeTheme, oklchToRgba, toNative } from './native';
import { scales, type ThemeMode, type ThemeName, themes } from './values';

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
    const stylexNames = [...stylexTs.matchAll(/^ {2}(\w+): 'var\(--/gm)].map((m) => m[1]).sort();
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
    for (const [k, v] of Object.entries(css)) expect(native[k], `${theme}/${mode}/${k}`).toEqual(toNative(px(v)));
  });
});

describe('oklch conversion for React Native', () => {
  test('known colors', () => {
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

  test('the design source file exists next to the outputs', () => {
    expect(readFileSync(SOURCE, 'utf8')).toContain('--bg');
  });
});
