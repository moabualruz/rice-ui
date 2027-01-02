import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';

import { CONTRAST, DESIGN, readFrom, riceResolver } from '../scripts/gen-tokens.ts';
import { buildBrand } from './brand.ts';
import { main } from './cli.ts';
import { nativeTheme } from './native.ts';

const PRESETS = ['aqua', 'airfvr'] as const;
const THEMES = ['observatory', 'atelier', 'terminal'] as const;
const contrast = JSON.parse(readFileSync(CONTRAST, 'utf8'));

function buildPreset(slug: (typeof PRESETS)[number]) {
  const overlayFile = join(DESIGN, 'brands', `${slug}.tokens.json`);
  const overlay = JSON.parse(readFileSync(overlayFile, 'utf8'));
  return buildBrand(riceResolver(), readFrom(DESIGN), slug, overlay, contrast);
}

describe('Avatar appearance', () => {
  const air = buildPreset('airfvr');
  const aqua = buildPreset('aqua');

  test.each(THEMES)('%s preserves the kit defaults and AirFVR appearance', (theme) => {
    for (const mode of ['light', 'dark'] as const) {
      for (const options of [{}, { brand: aqua.values }]) {
        const t = nativeTheme(theme, mode, options);
        expect(t).toMatchObject({ avatarBg: t.surface2, avatarBorderWidth: 1, avatarFont: t.fontBody, avatarFw: t.fwEmph });
      }
      const t = nativeTheme(theme, mode, { brand: air.values });
      expect(t).toMatchObject({ avatarBorderWidth: 0, avatarFont: 'Unbounded', avatarFw: 400 });
      expect([t.fg, t.avatarBg]).toEqual(mode === 'light' ? ['#141414', '#c4c4c4'] : ['#ffffff', '#2f405c']);
    }
  });

  test('checks initials against the actual fill and rejects the light fill in dark mode', () => {
    expect(air.contrast).toEqual([]);
    expect(air.css).toContain('--avatar-border-width: 0px;');
    expect(air.css).toContain('--avatar-font: Unbounded;');
    expect(air.stylexTs).toContain('avatar-bg');
    const overlay = JSON.parse(readFileSync(join(DESIGN, 'brands', 'airfvr.tokens.json'), 'utf8'));
    overlay.palette.dark['avatar-bg'] = overlay.palette.light['avatar-bg'];
    const bad = buildBrand(riceResolver(), readFrom(DESIGN), 'airfvr', overlay, contrast);
    expect(bad.contrast.filter((line) => line.includes('dark: text fg on avatar-bg '))).toHaveLength(THEMES.length);
  });
});

describe('the rice-tokens preset command', () => {
  test.each(THEMES)('%s: Aqua fills the destructive button, plain Rice and AirFVR keep it outlined', (theme) => {
    const aqua = buildPreset('aqua');
    const air = buildPreset('airfvr');
    for (const mode of ['light', 'dark'] as const) {
      for (const options of [{}, { brand: air.values }]) {
        const t = nativeTheme(theme, mode, options);
        expect(t).toMatchObject({
          dangerActionBg: t.surface,
          dangerActionHover: t.dangerSoft,
          dangerActionFg: t.danger,
          dangerActionBorder: t.danger,
          dangerActionNativeBg: t.surface2,
          dangerActionNativePressed: t.border,
        });
      }
      const t = nativeTheme(theme, mode, { brand: aqua.values });
      expect(t).toMatchObject({
        dangerActionBg: t.danger,
        dangerActionFg: mode === 'light' ? t.surface : '#000000',
        dangerActionBorder: t.danger,
        dangerActionNativeBg: t.danger,
        dangerActionNativePressed: t.dangerActionHover,
      });
      expect(t.dangerActionHover).not.toBe(t.dangerActionBg);
    }
  });

  test('negative control: a light label on the dark Aqua danger fill fails the contrast gate', () => {
    const overlay = JSON.parse(readFileSync(join(DESIGN, 'brands', 'aqua.tokens.json'), 'utf8'));
    overlay.palette.dark['danger-action-fg'] = { $value: '{palette.dark.fg}' };
    const bad = buildBrand(riceResolver(), readFrom(DESIGN), 'aqua', overlay, contrast);
    expect(bad.contrast.filter((line) => line.includes('dark: text danger-action-fg on danger-action-bg '))).toHaveLength(THEMES.length);
  });

  const out = mkdtempSync(join(tmpdir(), 'rice-tokens-preset-'));
  afterAll(() => rmSync(out, { recursive: true, force: true }));

  test.each(PRESETS)('emits CSS, StyleX and native values for %s matching buildBrand and passes contrast', (slug) => {
    const expected = buildPreset(slug);
    const dir = join(out, slug);
    const lines: string[] = [];

    expect(main(['preset', slug, '--out', dir], (line) => lines.push(line))).toBe(0);
    expect(readdirSync(dir).sort()).toEqual([`${slug}.brand.css`, `${slug}.brand.stylex.ts`, `${slug}.brand.values.ts`]);
    expect(readFileSync(join(dir, `${slug}.brand.css`), 'utf8')).toBe(expected.css);
    expect(readFileSync(join(dir, `${slug}.brand.stylex.ts`), 'utf8')).toBe(expected.stylexTs);
    expect(readFileSync(join(dir, `${slug}.brand.values.ts`), 'utf8')).toBe(expected.valuesTs);
    expect(expected.contrast).toEqual([]);
    expect(lines.filter((line) => line.startsWith('contrast: '))).toEqual([]);
  });

  test('uses the literal Aqua accent hover and pressed colors in light and dark modes across all themes', () => {
    const aqua = buildPreset('aqua');
    expect(Object.keys(aqua.values.themes).sort()).toEqual([...THEMES].sort());
    for (const theme of THEMES) {
      expect(aqua.values.themes[theme]?.light).toMatchObject({ accentHover: '#105a7c', accentPressed: '#114863' });
      expect(aqua.values.themes[theme]?.dark).toMatchObject({ accentHover: '#91e2f3', accentPressed: '#c4f1fb' });
    }
    expect(aqua.valuesTs).toMatch(/^export const aquaBrand = \{/m);
    expect(aqua.css).toContain('--accent-hover: #105a7c;');
    expect(aqua.css).toContain('--accent-pressed: #114863;');
    expect(aqua.css).toContain('--accent-hover: #91e2f3;');
    expect(aqua.css).toContain('--accent-pressed: #c4f1fb;');
  });

  test('keeps AirFVR control sizing and platform target floors on iOS and Android across both densities, modes and themes', () => {
    const airfvr = buildPreset('airfvr');
    const cases = [
      ['ios', 'comfortable', 58, 58, 44],
      ['ios', 'compact', 48, 48, 44],
      ['android', 'comfortable', 58, 58, 48],
      ['android', 'compact', 48, 48, 48],
    ] as const;
    for (const theme of THEMES) {
      for (const mode of ['light', 'dark'] as const) {
        for (const [platform, density, controlMd, controlLg, targetMin] of cases) {
          const t = nativeTheme(theme, mode, { brand: airfvr.values, density, platform });
          expect(t.controlMd).toBe(controlMd);
          expect(t.controlLg).toBe(controlLg);
          expect(t.targetMin).toBe(targetMin);
        }
      }
    }
  });

  test('uses the literal AirFVR accent colors in light and dark modes across all themes', () => {
    const airfvr = buildPreset('airfvr');
    expect(Object.keys(airfvr.values.themes).sort()).toEqual([...THEMES].sort());
    for (const theme of THEMES) {
      expect(airfvr.values.themes[theme]?.light).toMatchObject({ accent: '#4255ff' });
      expect(airfvr.values.themes[theme]?.dark).toMatchObject({ accent: '#a3adff' });
    }
    expect(airfvr.valuesTs).toMatch(/^export const airfvrBrand = \{/m);
    expect(airfvr.stylexTs).toMatch(/^export const airfvrBrand = \{/m);
    expect(airfvr.css).toContain('--accent: #4255ff;');
    expect(airfvr.css).toContain('--accent: #a3adff;');
  });

  test('honors --only and rejects unsupported output kinds', () => {
    const aqua = buildPreset('aqua');
    const stylexDir = join(out, 'only-stylex');
    expect(main(['preset', 'aqua', '--out', stylexDir, '--only', 'stylex'], () => {})).toBe(0);
    expect(readdirSync(stylexDir)).toEqual(['aqua.brand.stylex.ts']);
    expect(readFileSync(join(stylexDir, 'aqua.brand.stylex.ts'), 'utf8')).toBe(aqua.stylexTs);

    const airfvr = buildPreset('airfvr');
    const subsetDir = join(out, 'only-css-values');
    expect(main(['preset', 'airfvr', '--out', subsetDir, '--only', 'css,values'], () => {})).toBe(0);
    expect(readdirSync(subsetDir).sort()).toEqual(['airfvr.brand.css', 'airfvr.brand.values.ts']);
    expect(readFileSync(join(subsetDir, 'airfvr.brand.css'), 'utf8')).toBe(airfvr.css);
    expect(readFileSync(join(subsetDir, 'airfvr.brand.values.ts'), 'utf8')).toBe(airfvr.valuesTs);

    expect(() => main(['preset', 'aqua', '--out', join(out, 'only-invalid'), '--only', 'svg'], () => {})).toThrow(/svg/);
    expect(() => main(['preset', 'aqua', '--out', join(out, 'only-constructor'), '--only', 'constructor'], () => {})).toThrow(/constructor/);
  });

  test('rejects invalid preset names', () => {
    for (const bad of ['unknown', 'Bad Name', '../airfvr', 'aqua/../../x']) {
      expect(() => main(['preset', bad, '--out', join(out, 'invalid')], () => {})).toThrow();
    }
  });
});
