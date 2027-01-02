import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';

import { CONTRAST, DESIGN, readFrom, riceResolver } from '../scripts/gen-tokens.ts';
import { buildBrand, withBrand } from './brand.ts';
import { main } from './cli.ts';
import { nativeTheme } from './native.ts';

// The AirFVR fixture proves a real product brand fits the overlay contract. It is a test fixture only; rice-ui
// ships no brand.
const overlayFile = join(import.meta.dirname, '../fixtures/brands/airfvr.tokens.json');
const overlay = JSON.parse(readFileSync(overlayFile, 'utf8'));
const contrast = JSON.parse(readFileSync(CONTRAST, 'utf8'));
const build = buildBrand(riceResolver(), readFrom(DESIGN), 'airfvr', overlay, contrast);

describe('a product brand overlay (the AirFVR fixture)', () => {
  test('changes only what the product defines: fonts, radius roles, the light palette, five dark roles and the densities', () => {
    expect(build.values.scales).toEqual({
      avatarFont: build.values.scales.fontBody,
      fontBody: 'Poppins, "Inter Variable", system-ui, -apple-system, "Segoe UI", "Noto Sans", "Noto Sans Arabic", "Geeza Pro", Tahoma, sans-serif',
      rAction: 8,
      rField: 12,
      rSurface: 20,
      rBar: 40,
    });
    expect(build.values.densities).toEqual({ comfortable: { controlMd: 58, controlLg: 58 }, compact: { controlMd: 48, targetMin: 44 } });
    expect(Object.keys(build.values.themes)).toEqual(['observatory', 'atelier', 'terminal']);
    expect(Object.keys(build.values.themes.atelier.dark ?? {}).sort()).toEqual(['bg', 'dangerActionBg', 'fg', 'fg2', 'fontDisplay', 'surface', 'surfaceSunk']);
    expect(build.values.themes.terminal.light).toMatchObject({ bg: '#ffffff', accent: '#4255ff', accentFg: '#ffffff', overlayScrim: 'rgba(20, 27, 39, 0.6)' });
  });

  test('the CSS overlay is keyed by data-brand on top of the theme, mode and density attributes', () => {
    expect(build.css).toMatch(/^\[data-brand="airfvr"\] \{\n {2}--font-body: Poppins,/m);
    expect(build.css).toContain('[data-brand="airfvr"][data-theme="observatory"][data-mode="light"], [data-brand="airfvr"]:not([data-theme])[data-mode="light"] {');
    expect(build.css).toContain('[data-brand="airfvr"][data-theme="atelier"]:not([data-mode="light"]) {');
    expect(build.css).toContain('[data-brand="airfvr"]:not([data-density]), [data-brand="airfvr"][data-density="comfortable"] {\n  --control-md: 58px;\n  --control-lg: 58px;\n}');
    expect(build.css).toContain('[data-brand="airfvr"][data-density="compact"] {\n  --control-md: 48px;\n  --target-min: 44px;\n}');
  });

  test('the StyleX overlay is complete: one createTheme per group, theme, mode and density, against the published groups', () => {
    expect(build.stylexTs).toContain('import { density, palette, scale } from "@moabualruz/rice-ui-tokens/tokens.stylex";');
    expect(build.stylexTs.match(/stylex\.createTheme\(palette, \{/g)).toHaveLength(6);
    expect(build.stylexTs.match(/stylex\.createTheme\(density, \{/g)).toHaveLength(2);
    expect(build.stylexTs).toContain('const airfvrScale = stylex.createTheme(scale, {');
    expect(build.stylexTs).toMatch(/export const airfvrBrand = \{\n {2}scale: airfvrScale,\n {2}palette: \{/);
    expect(build.valuesTs).toContain('export const airfvrBrand = {');
  });

  test('the native theme takes the brand values', () => {
    const t = nativeTheme('observatory', 'light', { brand: build.values });
    expect(t.accent).toBe('#4255ff');
    expect(t.rField).toBe(12);
    expect(t.controlMd).toBe(58);
    expect(nativeTheme('observatory', 'light', { brand: build.values, density: 'compact' }).controlMd).toBe(48);
  });

  // Findings, not tuning: the AirFVR Figma status colors are bright fills and miss WCAG text contrast as rice
  // uses them (status words on surfaces). The list is recorded so a change to it is visible in review.
  test('the contrast gate runs on the brand and reports every pair it misses', () => {
    expect(build.contrast).toContain('observatory light: text success on bg is 2.19:1, needs 4.5:1');
    expect(build.contrast).toContain('observatory light: non-text border-strong on bg is 2.01:1, needs 3:1');
    expect(build.contrast).toMatchSnapshot();
  });

  test('a brand may not introduce tokens rice does not have, and needs a valid name and a brand modifier', () => {
    expect(() => buildBrand(riceResolver(), readFrom(DESIGN), 'x', { invented: { $type: 'number', $value: 1 } })).toThrow(/invented is not a rice token/);
    expect(() => buildBrand(riceResolver(), readFrom(DESIGN), 'Bad Name', {})).toThrow(/lower case/);
    const { brand: _brand, ...modifiers } = riceResolver().modifiers ?? {};
    expect(() => withBrand({ ...riceResolver(), modifiers }, 'x', [])).toThrow(/needs a "brand" modifier/);
    expect(buildBrand(riceResolver(), readFrom(DESIGN), 'empty', {}).contrast).toEqual([]);
  });
});

test('a platform-only compact override survives resolution without changing web or iOS', () => {
  const target = { $value: { value: 24, unit: 'px' }, $extensions: { 'dev.rice-ui': { platforms: { android: { value: 56, unit: 'px' } } } } };
  const { values, css } = buildBrand(riceResolver(), readFrom(DESIGN), 'tall', { density: { compact: { 'target-min': target } } });
  expect(css).not.toContain('--target-min:');
  expect(nativeTheme('observatory', 'dark', { density: 'compact', brand: values, platform: 'android' }).targetMin).toBe(56);
  expect(nativeTheme('observatory', 'dark', { density: 'compact', brand: values, platform: 'ios' }).targetMin).toBe(44);
});

test('a platform override equal to the Rice floor still wins over the general size of the brand', () => {
  const target = { $value: { value: 56, unit: 'px' }, $extensions: { 'dev.rice-ui': { platforms: { android: { value: 48, unit: 'px' } } } } };
  const { values } = buildBrand(riceResolver(), readFrom(DESIGN), 'wide', { density: { compact: { 'target-min': target } } });
  expect(nativeTheme('observatory', 'dark', { density: 'compact', brand: values, platform: 'android' }).targetMin).toBe(48);
  expect(nativeTheme('observatory', 'dark', { density: 'compact', brand: values, platform: 'ios' }).targetMin).toBe(56);
});

describe('the rice-tokens command line', () => {
  const out = mkdtempSync(join(tmpdir(), 'rice-tokens-'));
  afterAll(() => rmSync(out, { recursive: true, force: true }));
  const lines: string[] = [];
  const log = (line: string) => lines.push(line);

  test('brand writes the three overlay files and prints the contrast misses; --strict fails on a miss', () => {
    expect(main(['brand', overlayFile, '--name', 'airfvr', '--out', out], log)).toBe(0);
    expect(readFileSync(join(out, 'airfvr.brand.css'), 'utf8')).toBe(build.css);
    expect(readFileSync(join(out, 'airfvr.brand.stylex.ts'), 'utf8')).toBe(build.stylexTs);
    expect(readFileSync(join(out, 'airfvr.brand.values.ts'), 'utf8')).toBe(build.valuesTs);
    expect(lines.filter((l) => l.startsWith('contrast: '))).toHaveLength(build.contrast.length);
    expect(main(['brand', overlayFile, '--name', 'airfvr', '--out', out, '--strict'], log)).toBe(1);
    expect(() => main(['brand', overlayFile], log)).toThrow(/--name is required/);
    const one = join(out, 'one');
    expect(main(['brand', overlayFile, '--name', 'airfvr', '--out', one, '--only', 'stylex'], log)).toBe(0);
    expect(readdirSync(one)).toEqual(['airfvr.brand.stylex.ts']);
    expect(() => main(['brand', overlayFile, '--name', 'airfvr', '--only', 'svg'], log)).toThrow(/not svg/);
  });

  test('figma and tokens-studio write DTCG files from the fixtures', () => {
    const figmaOut = join(out, 'figma.tokens.json');
    const fixtures = join(import.meta.dirname, '../fixtures');
    expect(main(['figma', join(fixtures, 'figma/variables-local.json'), '--out', figmaOut, '--map', join(fixtures, 'figma/mapping.json')], log)).toBe(0);
    expect(JSON.parse(readFileSync(figmaOut, 'utf8')).palette.dark.bg.$value).toBe('{primitives.gray.900}');
    expect(main(['figma', join(fixtures, 'figma/variables-local.json'), '--out', join(out, 'plain.tokens.json')], log)).toBe(0);
    expect(main(['tokens-studio', join(fixtures, 'tokens-studio/tokens.json'), '--out', join(out, 'ts')], log)).toBe(0);
    expect(JSON.parse(readFileSync(join(out, 'ts/tokens.resolver.json'), 'utf8')).version).toBe('2025.10');
    expect(JSON.parse(readFileSync(join(out, 'ts/dark.tokens.json'), 'utf8')).bg.$type).toBe('color');
    expect(() => main(['figma', 'x.json'], log)).toThrow(/--out is required/);
    expect(() => main(['tokens-studio', 'x.json'], log)).toThrow(/--out is required/);
  });

  test('a preset cannot load a caller file or silently select a different brand', () => {
    expect(main(['preset'], log)).toBe(2);
    expect(() => main(['preset', '../fixtures/brands/airfvr'], log)).toThrow(/invalid preset/);
    expect(() => main(['preset', 'aqua', '--name', 'other'], log)).toThrow(/--name/);
  });

  test('an option without its value is refused before anything is written', () => {
    expect(() => main(['preset', 'aqua', '--out'], log)).toThrow(/--out needs a value/);
    expect(() => main(['preset', 'aqua', '--out', '--only', 'css'], log)).toThrow(/--out needs a value/);
    expect(() => main(['preset', 'aqua', '--out', out, '--only'], log)).toThrow(/--only needs a value/);
    expect(() => main(['preset', 'aqua', '--out', out, '--out'], log)).toThrow(/--out needs a value/);
  });

  test('usage and unknown commands', () => {
    expect(main([], log)).toBe(2);
    expect(main(['--help', 'x'], log)).toBe(0);
    expect(lines.some((l) => l.startsWith('usage: rice-tokens brand'))).toBe(true);
    expect(() => main(['paint', 'x'], log)).toThrow(/unknown command paint/);
  });
});

describe('the Storybook example brand', () => {
  test('is the current output of the AirFVR fixture (run npm run gen:story-brand in packages/web)', () => {
    const story = join(import.meta.dirname, '../../web/.storybook/brands/airfvr.brand.stylex.ts');
    expect(readFileSync(story, 'utf8')).toBe(build.stylexTs);
  });
});
