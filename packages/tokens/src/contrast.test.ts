import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';

import { CONTRAST } from '../scripts/gen-tokens.ts';
import { type ContrastFile, luminance, MINIMUM, measure, type Pair, parseColor, parsePairs, ratio } from './contrast.ts';
import { type ThemeMode, type ThemeName, themes } from './values';

const file: ContrastFile = JSON.parse(readFileSync(CONTRAST, 'utf8'));
const pairs = parsePairs(file);
const THEMES = Object.keys(themes) as ThemeName[];
const MODES: ThemeMode[] = ['dark', 'light'];
const roles = (theme: ThemeName, mode: ThemeMode) => themes[theme][mode] as unknown as Record<string, string | number>;

// failures lists every declared pair that misses its minimum, naming the theme, mode and pair.
function failures(rolesOf: (theme: ThemeName, mode: ThemeMode) => Record<string, string | number>): string[] {
  const out: string[] = [];
  for (const theme of THEMES) {
    for (const mode of MODES) {
      for (const pair of pairs) {
        const m = measure(pair, rolesOf(theme, mode));
        if (m.ratio < m.minimum)
          out.push(
            `${theme} ${mode}: ${pair.kind} ${pair.fg} on ${pair.bg}${pair.over === 'surface' ? '' : ` over ${pair.over}`} is ${m.ratio.toFixed(2)}:1, needs ${m.minimum}:1`,
          );
      }
    }
  }
  return out;
}

describe('the contrast gate', () => {
  test('the pair list lives beside the token source (design/contrast.json) and covers text, non-text, the new roles and the chart series', () => {
    expect(pairs.length).toBeGreaterThanOrEqual(60);
    const names = new Set(pairs.flatMap((p) => [p.fg, p.bg]));
    for (const role of [
      'fg',
      'fg-3',
      'accent-text',
      'focus',
      'focus-ring',
      'border-strong',
      'stale-fg',
      'unknown-border',
      'partial-bg',
      'selection',
      'diff-add',
      'log-stderr',
      'cat-1',
      'cat-5',
    ]) {
      expect(names, role).toContain(role);
    }
    expect(pairs.some((p) => p.kind === 'text')).toBe(true);
    expect(pairs.some((p) => p.kind === 'non-text')).toBe(true);
  });

  test('every declared pair meets WCAG 2.2 AA in all six theme and mode combinations', () => {
    expect(failures(roles)).toEqual([]);
  });

  test('negative control: a lowered value fails and the failure names the theme, mode and pair', () => {
    const lowered = (theme: ThemeName, mode: ThemeMode) => ({
      ...roles(theme, mode),
      ...(theme === 'atelier' && mode === 'light' ? { fg3: 'oklch(0.700 0.016 232)', focusRing: 'oklch(0.900 0.01 232)' } : {}),
    });
    const found = failures(lowered);
    expect(found.some((f) => f.startsWith('atelier light: text fg-3 on surface is '))).toBe(true);
    expect(found.some((f) => f.startsWith('atelier light: non-text focus-ring on bg is '))).toBe(true);
    expect(found.every((f) => f.startsWith('atelier light:'))).toBe(true);
  });

  test('the new roles exist in every theme and mode', () => {
    const wanted = ['stale', 'unknown', 'partial']
      .flatMap((n) => [`${n}Fg`, `${n}Bg`, `${n}Border`])
      .concat(['focusRing', 'selection', 'diffAdd', 'diffRemove', 'diffContext', 'logStderr', 'overlayScrim']);
    for (const theme of THEMES)
      for (const mode of MODES) for (const role of wanted) expect(roles(theme, mode)[role], `${theme} ${mode} ${role}`).toEqual(expect.stringContaining('oklch('));
  });

  test('the stale, unknown and partial marks differ from each other (not only from the neutral text)', () => {
    for (const theme of THEMES) {
      for (const mode of MODES) {
        const r = roles(theme, mode);
        expect(new Set([r.staleFg, r.unknownFg, r.partialFg]).size).toBe(3);
        expect(new Set([r.staleBorder, r.unknownBorder, r.partialBorder]).size).toBe(3);
      }
    }
  });
});

describe('contrast math', () => {
  test('black on white is 21:1 and a color against itself is 1:1', () => {
    expect(ratio({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 })).toBeCloseTo(21, 5);
    expect(ratio({ r: 9, g: 9, b: 9 }, { r: 9, g: 9, b: 9 })).toBe(1);
    expect(luminance({ r: 255, g: 255, b: 255 })).toBeCloseTo(1, 5);
  });

  test('translucent colors are composited over the backdrop before measuring', () => {
    const opaque = measure({ kind: 'text', fg: 'fg', bg: 'bg', over: 'surface' }, { fg: 'oklch(1 0 0)', bg: 'oklch(0 0 0)', surface: 'oklch(0 0 0)' });
    expect(opaque.ratio).toBeCloseTo(21, 0);
    const halfWhiteOverBlack = measure({ kind: 'text', fg: 'fg', bg: 'bg', over: 'surface' }, { fg: 'oklch(1 0 0)', bg: 'oklch(1 0 0 / 0.5)', surface: 'oklch(0 0 0)' });
    expect(halfWhiteOverBlack.ratio).toBeLessThan(opaque.ratio);
    expect(halfWhiteOverBlack.ratio).toBeCloseTo(3.95, 1);
    expect(parseColor('oklch(0.5 0 0 / 0.25)').a).toBe(0.25);
  });

  test('the minimums are the WCAG 2.2 AA values', () => {
    expect(MINIMUM).toEqual({ text: 4.5, large: 3, 'non-text': 3 });
  });

  test('the pair reader accepts groups and over clauses and rejects malformed lines', () => {
    const block = (...pairs: string[]): ContrastFile => ({ groups: [{ note: 'a note', pairs }] });
    expect(parsePairs(block('text fg bg', 'large fg-2 bg over surface-sunk'))).toEqual<Pair[]>([
      { kind: 'text', fg: 'fg', bg: 'bg', over: 'surface' },
      { kind: 'large', fg: 'fg-2', bg: 'bg', over: 'surface-sunk' },
    ]);
    expect(() => parsePairs(block('text fg'))).toThrow(/cannot read/);
    expect(() => parsePairs({} as ContrastFile)).toThrow(/no groups/);
    expect(parseColor('#ff0000')).toEqual({ r: 255, g: 0, b: 0, a: 1 });
    expect(parseColor('rgba(20, 27, 39, 0.6)')).toEqual({ r: 20, g: 27, b: 39, a: 0.6 });
    expect(() => measure({ kind: 'text', fg: 'fg', bg: 'zz', over: 'surface' }, { fg: 'oklch(1 0 0)', surface: 'oklch(0 0 0)' })).toThrow(/not a color/);
  });
});
