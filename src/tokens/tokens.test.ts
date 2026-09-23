import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, test } from 'vitest';

import { OUT_CSS, OUT_TS, SOURCE, blocks, generate } from '../../scripts/gen-tokens.mjs';

const css = readFileSync(SOURCE, 'utf8');
const themeBlocks = blocks(css).filter((b) => b.selector.includes('data-theme'));

describe('tokens are generated from docs/design/od/unified/tokens.css', () => {
  test('the committed themes.css and tokens.stylex.ts are what the generator makes (run npm run gen:tokens)', () => {
    const { themesCss, tokensTs } = generate(css);
    expect(readFileSync(OUT_CSS, 'utf8')).toBe(themesCss);
    expect(readFileSync(OUT_TS, 'utf8')).toBe(tokensTs);
  });

  test('every scale is carried over: type, space, radius, weight, tracking, motion and shell geometry', () => {
    const { names } = generate(css);
    for (const n of ['font-body', 'font-mono', 'font-display', 'fs-0', 'fs-6', 'lh-body', 'fw-announce', 'track-caps', 'sp-1', 'sp-11', 'r-xs', 'r-pill', 'ease-out', 'dur-drawer', 'top-h', 'rail-w', 'drawer-w'])
      expect(names).toContain(n);
  });

  test('all six theme and mode blocks declare every colour role, shadow and scrim', () => {
    expect(themeBlocks.map((b) => b.selector)).toHaveLength(6);
    const roles = themeBlocks[0].props.filter((p) => p !== 'font-display');
    expect(roles).toEqual(expect.arrayContaining(['bg', 'surface-sunk', 'fg-3', 'accent-text', 'focus', 'info-soft', 'cat-5', 'shadow-1', 'shadow-3', 'scrim']));
    for (const b of themeBlocks) expect(b.props, b.selector).toEqual(expect.arrayContaining(roles));
  });
});

// WCAG 2.2 contrast over the token pairs the shell renders (text 4.5:1, control boundaries 3:1), per
// theme and mode, with OKLCH converted through OKLab to linear sRGB.
function luminance(value: string): number {
  const m = value.match(/oklch\(([\d.]+) ([\d.]+) ([\d.]+)/);
  if (!m) throw new Error(`not an oklch colour: ${value}`);
  const [L, C, H] = m.slice(1).map(Number);
  const a = C * Math.cos((H * Math.PI) / 180);
  const b = C * Math.sin((H * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const mm = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * s,
  ].map((v) => Math.min(1, Math.max(0, v)));
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
const ratio = (x: string, y: string) => {
  const [a, b] = [luminance(x), luminance(y)].sort((p, q) => q - p);
  return (a + 0.05) / (b + 0.05);
};

const PAIRS: [string, string, number][] = [
  ['fg', 'bg', 4.5], ['fg', 'surface', 4.5], ['fg', 'surface-2', 4.5],
  ['fg-2', 'bg', 4.5], ['fg-2', 'surface', 4.5], ['fg-3', 'bg', 4.5], ['fg-3', 'surface', 4.5], ['fg-3', 'surface-2', 4.5],
  ['accent-fg', 'accent', 4.5], ['accent-fg', 'accent-text', 4.5], ['accent-text', 'bg', 4.5], ['accent-text', 'surface', 4.5],
  ['success', 'bg', 4.5], ['warn', 'bg', 4.5], ['danger', 'bg', 4.5], ['info', 'bg', 4.5],
  ['success', 'surface', 4.5], ['warn', 'surface', 4.5], ['danger', 'surface', 4.5], ['info', 'surface', 4.5],
  ['border-strong', 'bg', 3], ['border-strong', 'surface', 3], ['border-strong', 'surface-sunk', 3], ['focus', 'bg', 3],
];

describe.each(themeBlocks.map((b) => [b.selector]))('%s meets WCAG AA', (selector) => {
  const body = css.slice(css.indexOf(selector)).match(/\{([^}]*)\}/)![1];
  const role = (n: string) => body.match(new RegExp(`--${n}:\\s*([^;]+);`))![1];
  test.each(PAIRS)('%s on %s', (fg, bg, min) => {
    expect(ratio(role(fg), role(bg))).toBeGreaterThanOrEqual(min);
  });
});

// Lint: StyleX silently drops the `background` shorthand (it emitted no CSS and left buttons white on
// white), so no style object may use it; set backgroundColor (or backgroundImage) instead.
test('no StyleX style uses the background shorthand', () => {
  const src = join(dirname(OUT_TS), '..');
  const files = (dir: string): string[] =>
    readdirSync(dir).flatMap((f) => {
      const p = join(dir, f);
      return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(f) && !f.endsWith('.test.ts') && !f.endsWith('.test.tsx') ? [p] : [];
    });
  const offenders = files(src).filter((f) => /(^|[\s{,])background\s*:/m.test(readFileSync(f, 'utf8')));
  expect(offenders).toEqual([]);
});
