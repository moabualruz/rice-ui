import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

import { FONT_FILES, FONTS_DIR, OUT_CSS, SOURCE } from '../scripts/gen-tokens.mjs';
import { TONES, toneGlyph } from './tones';
import { scales } from './values';

const source = readFileSync(SOURCE, 'utf8');
const themesCss = readFileSync(OUT_CSS, 'utf8');
const mediaBlock = (css: string, query: string) => new RegExp(`@media \\(${query}\\) \\{[\\s\\S]*?\\n\\}`).exec(css)?.[0] ?? '';

describe('reduced motion', () => {
  test('the shipped CSS resolves the motion tokens to zero under prefers-reduced-motion', () => {
    const block = mediaBlock(themesCss, 'prefers-reduced-motion: reduce');
    expect(block).toMatch(/--dur-fast: 0ms/);
    expect(block).toMatch(/--dur-base: 0ms/);
    expect(block).toMatch(/--dur-drawer: 0ms/);
    expect(block).toMatch(/transition-duration: 0ms !important/);
    expect(block).toMatch(/animation-duration: 0ms !important/);
  });

  test('the motion scales outside the media query stay non-zero (the zeroing is conditional)', () => {
    expect(scales.durFast).toBe(150);
    expect(scales.durBase).toBe(200);
    expect(scales.durDrawer).toBe(260);
  });
});

describe('forced colors', () => {
  const block = mediaBlock(themesCss, 'forced-colors: active');
  test('the shipped CSS maps the focus ring, borders and status marks to system colors', () => {
    expect(block).not.toBe('');
    expect(block).toMatch(/--focus: Highlight/);
    expect(block).toMatch(/--focus-ring: Highlight/);
    expect(block).toMatch(/--border: CanvasText/);
    expect(block).toMatch(/--border-strong: CanvasText/);
    expect(block).toMatch(/--(success|danger|warn|info): CanvasText/);
    expect(block).toMatch(/\[data-tone\]/);
    expect(block).toMatch(/:focus-visible[^{]*\{[^}]*outline: 2px solid Highlight !important/);
  });

  test('the block lives in the one token source, not only in the generated file', () => {
    expect(mediaBlock(source, 'forced-colors: active')).toBe(block);
  });
});

describe('tones carry a non-color indicator', () => {
  test('every tone has a glyph and a shape name, and no two tones share a glyph', () => {
    expect([...TONES].sort()).toEqual(Object.keys(toneGlyph).sort());
    const glyphs = TONES.map((tone) => toneGlyph[tone].glyph);
    expect(new Set(glyphs).size).toBe(TONES.length);
    for (const tone of TONES) {
      expect(toneGlyph[tone].glyph.length, tone).toBeGreaterThan(0);
      expect(toneGlyph[tone].shape, tone).not.toBe('');
    }
  });
});

describe('fonts are bundled, never fetched', () => {
  test('the design source and the generated CSS load fonts only from the bundled files', () => {
    for (const css of [source, themesCss]) {
      expect(css).not.toMatch(/@import\s+url\(\s*['"]?https?:/i);
      expect(css).not.toMatch(/@import\s+['"]https?:/i);
      expect(css).not.toMatch(/url\(\s*['"]?(https?:)?\/\//i);
      expect(css).not.toMatch(/fonts\.(googleapis|gstatic)\.com/i);
    }
    const bundled = new Set(readdirSync(FONTS_DIR));
    for (const m of source.matchAll(/url\(fonts\/([^)]+)\)/g)) expect(bundled.has(m[1]), m[1]).toBe(true);
  });

  test('the OFL license files travel with the fonts', () => {
    const files = new Set(readdirSync(FONTS_DIR));
    for (const license of FONT_FILES.map((f) => f[2]).filter((f) => f.startsWith('LICENSE'))) {
      expect(files.has(license), license).toBe(true);
      expect(readFileSync(join(FONTS_DIR, license), 'utf8')).toMatch(/SIL OPEN FONT LICENSE/i);
    }
  });

  test('negative control: the remote-font patterns the gate rejects do match a remote font rule', () => {
    const remote = '@import url("https://fonts.googleapis.com/css2?family=Inter");';
    expect(remote).toMatch(/@import\s+url\(\s*['"]?https?:/i);
    expect('src: url(//cdn.example/x.woff2)').toMatch(/url\(\s*['"]?(https?:)?\/\//i);
  });
});
