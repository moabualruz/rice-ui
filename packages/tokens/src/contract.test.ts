import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';

import { BASE_CSS, DESIGN, FONT_FILES, FONTS_DIR, OUT_CSS, RESOLVER } from '../scripts/gen-tokens.ts';
import { TONES, toneGlyph } from './tones';
import { scales } from './values';

const source = readFileSync(BASE_CSS, 'utf8');
const themesCss = readFileSync(OUT_CSS, 'utf8');
// base.css (element rules) and the generated variable overrides each have a reduced-motion and a forced-colors block.
const [rulesPart, varsPart] = themesCss.split('/* Reduced motion (variables)');
// mediaBlock is the first @media block for the query, up to its closing brace at column 0 (or two spaces inside the layer).
const mediaBlock = (css: string, query: string) => new RegExp(`@media \\(${query}\\) \\{[\\s\\S]*?\\n {0,2}\\}`).exec(css)?.[0] ?? '';

describe('reduced motion', () => {
  test('the variable block zeroes every duration token (important, also on re-themed subtrees), and base.css stops transitions', () => {
    const vars = mediaBlock(varsPart, 'prefers-reduced-motion: reduce');
    expect(vars).toContain(':root, [data-rice-theme], [data-brand] {');
    for (const duration of ['fast', 'base', 'drawer']) expect(vars).toContain(`--dur-${duration}: 0ms !important;`);
    const rules = mediaBlock(rulesPart, 'prefers-reduced-motion: reduce');
    expect(rules).toMatch(/transition-duration: 0ms !important/);
    expect(rules).toMatch(/animation-duration: 0ms !important/);
  });

  test('the motion scales outside the media query stay non-zero (the zeroing is conditional)', () => {
    expect(scales.durFast).toBe(150);
    expect(scales.durBase).toBe(200);
    expect(scales.durDrawer).toBe(260);
  });
});

describe('forced colors', () => {
  const vars = mediaBlock(varsPart, 'forced-colors: active');
  const rules = mediaBlock(rulesPart, 'forced-colors: active');
  test('the shipped CSS maps the focus ring, borders and status marks to system colors', () => {
    expect(vars).toContain(':root, [data-rice-theme], [data-theme], [data-brand] {');
    expect(vars).toMatch(/--focus: Highlight !important/);
    expect(vars).toMatch(/--focus-ring: Highlight/);
    expect(vars).toContain('--accent-hover: Highlight !important');
    expect(vars).toContain('--accent-pressed: Highlight !important');
    expect(vars).toMatch(/--border: CanvasText/);
    expect(vars).toContain('--avatar-bg: Canvas !important;');
    expect(vars).toContain('--danger-action-fg: CanvasText !important;');
    expect(vars).toContain('--danger-action-border: CanvasText !important;');
    expect(vars).not.toMatch(/--danger-action-(bg|hover):/);
    expect(vars).toMatch(/--border-strong: CanvasText/);
    expect(vars).toMatch(/--(success|danger|warn|info): CanvasText/);
    expect(rules).toMatch(/\[data-tone\]/);
    expect(rules).toMatch(/:focus-visible[^{]*\{[^}]*outline: 2px solid Highlight !important/);
  });

  test('the system colors live in the token source (the forced-colors mode file), and the element rules in base.css', () => {
    const forced = JSON.parse(readFileSync(join(DESIGN, 'tokens/mode/forced-colors.tokens.json'), 'utf8'));
    const declared = [...vars.matchAll(/--([a-z0-9-]+): ([A-Za-z]+) !important;/g)].map((d) => [d[1], d[2]]);
    expect(declared.length).toBeGreaterThan(15);
    for (const [name, system] of declared) expect(forced[name].$extensions['dev.rice-ui'].system, name).toBe(system);
    expect(mediaBlock(source, 'forced-colors: active')).toBe(rules);
    const resolver = JSON.parse(readFileSync(RESOLVER, 'utf8'));
    expect(resolver.modifiers.mode.contexts['forced-colors']).toEqual([{ $ref: 'tokens/mode/dark.tokens.json' }, { $ref: 'tokens/mode/forced-colors.tokens.json' }]);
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
