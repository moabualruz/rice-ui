import { expect, test } from 'vitest';
import { parseColor, ratio } from './contrast.ts';
import { checkText, interactionTokens, staticCss } from './static-css.ts';
import { staticDefaults, staticTokens } from './static-skins.ts';
import { scales } from './values.ts';

test('defaults follow the shipped colors, not the older prose or the application Aqua preset', () => {
  expect(staticDefaults).toEqual({ docs: 'aurora', marketing: 'atlas' });
  expect(staticTokens(staticDefaults.docs, 'light')).toMatchObject({ accent: 'oklch(0.40 0.15 264)', 'overlay-hue': 'oklch(0.72 0.16 80)' });
  expect(staticTokens('docs-aqua', 'dark')).toMatchObject({ accent: 'oklch(0.74 0.11 220)', 'motion-slow': '420ms', 'radius-xl': '24px' });
  expect(staticTokens(staticDefaults.marketing, 'light')).toMatchObject({ accent: 'hsl(239 78% 34%)', 'mesh-b': 'hsl(43 82% 58% / .42)', 'dur-hover': '160ms' });
  expect(staticTokens('graphite', 'dark')).toMatchObject({
    accent: 'hsl(86 84% 62%)',
    'overlay-deep': 'hsl(42 18% 80%)',
    'neutral-100': 'hsl(50 6% 94.5%)',
    'dur-reveal': '408ms',
    'dur-hover': '96ms',
  });
});

test.each(['aurora', 'docs-aqua', 'atlas', 'graphite'] as const)('%s is standalone in both modes', (skin) => {
  const css = staticCss(skin);
  const header = css.split('\n')[0];
  expect(header).toContain(`Rice UI static skin: ${skin}.`);
  expect(header).toContain('Apache-2.0');
  expect(header).toContain(skin === 'aurora' || skin === 'docs-aqua' ? '731984278fd40c7d0d67d5602976350797ef1460' : 'd4f7c9dfaf8a84ffbfd12ba52fe04cea1a99393b');
  expect(css).toContain(':root[data-mode="dark"]');
  expect(css).toContain(':root:not([data-mode])');
  expect(css).toContain('@media (prefers-color-scheme: dark)');
  expect(css).toContain('@media (forced-colors: active)');
  expect(css).toContain('--focus-ring: Highlight !important;');
  expect(css).toContain(':focus-visible');
  expect(css).not.toMatch(/@font-face|url\(|<svg|\.hero|undefined|NaN|light-dark\(/);
  for (const mode of ['light', 'dark'] as const) {
    const tokens = staticTokens(skin, mode);
    expect(tokens.sp6).toBe(`${scales.sp6}px`);
    expect(css).toContain(`--accent: ${tokens.accent};`);
    expect(css).toContain(`--shadow-raised: ${tokens['shadow-raised']};`);
    for (const [key, value] of Object.entries(tokens)) {
      if (value.endsWith('ms')) expect(css).toContain(`--${key}: 0ms !important;`);
    }
    const states = interactionTokens(tokens);
    expect(css).toContain(`--action-hover: ${states['action-hover']};`);
    expect(states['on-action']).toBe(tokens['on-accent']);
  }
});

test('only docs-aqua says in its sheet that the hover and pressed colors are candidates', () => {
  const note = /Candidate values, not approved brand values until the brand owner confirms them: --link-hover, --action-hover and --action-pressed/;
  expect(staticCss('docs-aqua')).toMatch(note);
  for (const skin of ['aurora', 'atlas', 'graphite'] as const) expect(staticCss(skin)).not.toMatch(/candidate/i);
});

test.each([
  ['aurora', 'oklch(0.58 0.018 264)', 'oklch(0.60 0.012 264)'],
  ['docs-aqua', 'oklch(0.58 0.016 220)', 'oklch(0.60 0.012 220)'],
  ['atlas', 'hsl(239 12% 48%)', 'hsl(239 12% 48%)'],
  ['graphite', 'hsl(50 6% 48%)', 'hsl(50 6% 48%)'],
] as const)('%s refuses the upstream subtle text stops and passes the shipped ones', (skin, light, dark) => {
  for (const [mode, upstream] of [
    ['light', light],
    ['dark', dark],
  ] as const) {
    const tokens = staticTokens(skin, mode);
    expect(() => checkText(tokens)).not.toThrow();
    expect(() => checkText({ ...tokens, 'fg-subtle': upstream })).toThrow('Unreadable text: fg-subtle on');
  }
});

test('a translucent color is refused, because its contrast depends on what is behind it', () => {
  const tokens = staticTokens('aurora', 'light');
  expect(() => checkText({ ...tokens, fg: 'oklch(0.24 0.02 264 / 0)' })).toThrow('must be opaque');
  expect(() => interactionTokens({ ...tokens, 'accent-fg': 'oklch(0.35 0.15 264 / 0.5)' })).toThrow('must be opaque');
});

test('unsafe brand stops stay available for decoration but not for action labels', () => {
  const graphite = staticTokens('graphite', 'light');
  expect(interactionTokens(graphite).action).not.toBe(graphite.accent);
  const docs = staticTokens('aurora', 'light');
  expect(interactionTokens(docs).action).toBe(docs.accent);
  expect(() => interactionTokens({ ...docs, fg: docs.bg, 'accent-fg': docs.bg })).toThrow('No readable interaction color');
});

test('a readable resting link cannot hide an unreadable hover on one surface', () => {
  const docs = staticTokens('aurora', 'light');
  expect(() => interactionTokens({ ...docs, fg: docs.surface })).toThrow('for link-hover on');
});

test.each(['aurora', 'atlas'] as const)('%s rejects pressed even when resting and hover fills pass', (skin) => {
  const tokens = staticTokens(skin, 'light');
  const states = { ...tokens, 'action-stop': '#777777', accent: '#777777', 'accent-hover': '#808080', 'on-accent': '#000000', fg: '#000000' };
  expect(() => interactionTokens(states)).toThrow('for action-pressed on');
  expect(() => interactionTokens({ ...states, 'accent-hover': states.accent })).toThrow('for action-hover on');
});

// Independent 8-bit sRGB fixtures for the label, raised/elevated surface and quiet wash.
test.each([
  ['atlas', 'dark', 'hsl(239 92% 66%)', 'hsl(239 92% 75%)', '#8587fa', '#121217', '#282933', '#16173c'],
  ['graphite', 'light', 'hsl(96 64% 36%)', 'hsl(96 64% 29%)', '#40791b', '#fdfdfc', '#f2f2f0', '#f5fbe9'],
] as const)('%s %s keeps its decorative accent and checks a same-hue action', (skin, mode, accent, action, fill, label, surface, quiet) => {
  const tokens = staticTokens(skin, mode);
  expect(tokens.accent).toBe(accent);
  expect(interactionTokens(tokens).action).toBe(action);
  expect(ratio(parseColor(fill), parseColor(label))).toBeGreaterThanOrEqual(4.5);
  expect(ratio(parseColor(fill), parseColor(surface))).toBeGreaterThanOrEqual(3);
  expect(ratio(parseColor(fill), parseColor(quiet))).toBeGreaterThanOrEqual(3);
  expect(interactionTokens({ ...tokens, 'action-stop': tokens['on-accent'] }).action).not.toBe(tokens['on-accent']);
});

test('quiet is a real backdrop for fills, links and rings, not a decorative exemption', () => {
  const t = staticTokens('aurora', 'light');
  const quiet = { ...t, 'accent-quiet': '#777777' };
  const flat = { ...t, accent: '#777777', 'accent-hover': '#777777', fg: '#777777', 'on-accent': '#000000' };
  expect(() => interactionTokens({ ...flat, 'accent-quiet': flat.accent })).toThrow('for action on');
  const link = { ...quiet, accent: '#000000', 'accent-hover': '#111111', 'accent-fg': '#777777', fg: '#000000', ring: '#777777' };
  expect(interactionTokens(link)).toMatchObject({ link: '#000000', 'focus-ring': '#000000' });
  expect(() => interactionTokens({ ...link, fg: '#333333', 'accent-fg': '#000000' })).toThrow('for link-hover on');
  expect(() => interactionTokens({ ...link, fg: '#333333' })).toThrow('for link on');
});
