import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

import { blocks, FONT_FILES, FONTS_DIR, fontSource, generate, OUT_CSS, OUT_TS, OUT_VALUES, SOURCE, values } from '../scripts/gen-tokens.mjs';

const css = readFileSync(SOURCE, 'utf8');
const themeBlocks = blocks(css).filter((b) => b.selector.includes('data-theme'));

describe('tokens are generated from design/tokens.css', () => {
  test('the committed themes.css, tokens.stylex.ts and values.ts are what the generator makes (run npm run gen)', () => {
    const { themesCss, tokensTs, valuesTs } = generate(css);
    expect(readFileSync(OUT_CSS, 'utf8')).toBe(themesCss);
    expect(readFileSync(OUT_TS, 'utf8')).toBe(tokensTs);
    expect(readFileSync(OUT_VALUES, 'utf8')).toBe(valuesTs);
  });

  test('the design ships the npm fonts it names, byte for byte, so text measures the same on every OS', () => {
    for (const [pkg, from, to] of FONT_FILES) expect(readFileSync(join(FONTS_DIR, to)).equals(readFileSync(fontSource(pkg, from))), to).toBe(true);
    for (const f of css.matchAll(/url\(fonts\/([^)]+)\)/g))
      expect(
        FONT_FILES.map((x) => x[2]),
        f[1],
      ).toContain(f[1]);
    expect(css).toMatch(/--font-body: "Inter Variable", system-ui/);
    expect(css).toMatch(/--font-mono: "JetBrains Mono Variable", ui-monospace/);
  });

  test('every scale is carried over: type, space, radius, weight, tracking, motion and shell geometry', () => {
    const { names } = generate(css);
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
    ])
      expect(names).toContain(n);
  });

  test('all six theme and mode blocks declare every colour role, shadow and scrim', () => {
    expect(themeBlocks.map((b) => b.selector)).toHaveLength(6);
    const roles = themeBlocks[0].props.filter((p) => p !== 'font-display');
    expect(roles).toEqual(expect.arrayContaining(['bg', 'surface-sunk', 'fg-3', 'accent-text', 'focus', 'info-soft', 'cat-5', 'shadow-1', 'shadow-3', 'scrim']));
    for (const b of themeBlocks) expect(b.props, b.selector).toEqual(expect.arrayContaining(roles));
  });
});

describe('the plain values for React Native', () => {
  const { scales, themes } = values(css);

  test('lengths and times are numbers, and everything else keeps its authored string', () => {
    expect(scales.sp6).toBe(16);
    expect(scales.fs2).toBe(14);
    expect(scales.durFast).toBe(150);
    expect(scales.lhBody).toBe(1.55);
    expect(scales.fwEmph).toBe(520);
    expect(scales.trackCaps).toBe('0.08em');
    expect(scales.fontBody).toMatch(/^"Inter Variable"/);
  });

  test('every theme and mode is a complete role map with the same keys', () => {
    const keys = Object.keys(themes.observatory.dark).sort();
    expect(Object.keys(themes)).toEqual(['observatory', 'atelier', 'terminal']);
    for (const [theme, modes] of Object.entries(themes)) for (const mode of ['dark', 'light'] as const) expect(Object.keys(modes[mode]).sort(), `${theme} ${mode}`).toEqual(keys);
    expect(keys).toEqual(expect.arrayContaining(['bg', 'fg', 'accent', 'danger', 'cat1', 'shadow3', 'scrim', 'fontDisplay']));
  });

  test('light overlays dark, and a theme keeps its own display font in both modes', () => {
    expect(themes.observatory.dark.bg).toBe('oklch(0.170 0.012 232)');
    expect(themes.observatory.light.bg).toBe('oklch(0.972 0.005 220)');
    expect(themes.atelier.light.fontDisplay).toBe(themes.atelier.dark.fontDisplay);
    expect(themes.atelier.dark.fontDisplay).not.toBe(themes.observatory.dark.fontDisplay);
  });
});

// WCAG 2.2 contrast over the token pairs the shell renders (text 4.5:1, control boundaries 3:1), per
// theme and mode: OKLCH through OKLab to sRGB, and a translucent role (accent-soft, the selected row)
// composited over bg in sRGB as the browser paints it.
type RGB = [number, number, number];
function srgb(value: string): { rgb: RGB; alpha: number } {
  const m = value.match(/oklch\(([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?/);
  if (!m) throw new Error(`not an oklch colour: ${value}`);
  const [L, C, H] = m.slice(1, 4).map(Number);
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const mm = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [
    4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s,
  ];
  const enc = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  return { rgb: lin.map((v) => enc(Math.min(1, Math.max(0, v)))) as RGB, alpha: m[4] ? Number(m[4]) : 1 };
}
const luminance = ([r, g, b]: RGB) => {
  const dec = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * dec(r) + 0.7152 * dec(g) + 0.0722 * dec(b);
};
const ratio = (x: RGB, y: RGB) => {
  const [a, b] = [luminance(x), luminance(y)].sort((p, q) => q - p);
  return (a + 0.05) / (b + 0.05);
};

// "tint" is the selected row: accent-soft over bg.
const PAIRS: [string, string, number][] = [
  ['fg', 'bg', 4.5],
  ['fg', 'surface', 4.5],
  ['fg', 'surface-2', 4.5],
  ['fg-2', 'bg', 4.5],
  ['fg-2', 'surface', 4.5],
  ['fg-3', 'bg', 4.5],
  ['fg-3', 'surface', 4.5],
  ['fg-3', 'surface-2', 4.5],
  ['accent-fg', 'accent', 4.5],
  ['accent-fg', 'accent-text', 4.5],
  ['accent-text', 'bg', 4.5],
  ['accent-text', 'surface', 4.5],
  ['success', 'bg', 4.5],
  ['warn', 'bg', 4.5],
  ['danger', 'bg', 4.5],
  ['info', 'bg', 4.5],
  ['success', 'surface', 4.5],
  ['warn', 'surface', 4.5],
  ['danger', 'surface', 4.5],
  ['info', 'surface', 4.5],
  ['fg-3', 'tint', 4.5],
  ['fg-2', 'tint', 4.5],
  ['success', 'tint', 4.5],
  ['warn', 'tint', 4.5],
  ['danger', 'tint', 4.5],
  ['info', 'tint', 4.5],
  ['accent-text', 'tint', 4.5],
  ['border-strong', 'bg', 3],
  ['border-strong', 'surface', 3],
  ['border-strong', 'surface-sunk', 3],
  ['focus', 'bg', 3],
];

describe.each(themeBlocks.map((b) => [b.selector]))('%s meets WCAG AA', (selector) => {
  const body = css.slice(css.indexOf(selector)).match(/\{([^}]*)\}/)?.[1] ?? '';
  const role = (n: string) => srgb(body.match(new RegExp(`--${n}:\\s*([^;]+);`))?.[1] ?? '');
  const paint = (n: string): RGB => {
    if (n !== 'tint') return role(n).rgb;
    const { rgb, alpha } = role('accent-soft');
    const bg = role('bg').rgb;
    return rgb.map((c, i) => c * alpha + bg[i] * (1 - alpha)) as RGB;
  };
  test.each(PAIRS)('%s on %s', (fg, bg, min) => {
    expect(ratio(paint(fg), paint(bg))).toBeGreaterThanOrEqual(min);
  });
});
