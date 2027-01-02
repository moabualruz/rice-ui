import { MINIMUM, parseColor, ratio } from './contrast.ts';
import { type StaticMode, type StaticSkin, staticTokens } from './static-skins.ts';

// The kit already handles OKLCH. Marketing uses opaque, space-separated HSL.
function rgb(value: string) {
  const match = /^hsl\((\d+) (\d+)% ([\d.]+)%\)$/.exec(value);
  if (!match) {
    const color = parseColor(value);
    if (color.a !== 1) throw new Error(`A measured color must be opaque: ${value}`);
    return color;
  }
  const h = Number(match[1]) / 30;
  const l = Number(match[3]) / 100;
  const a = (Number(match[2]) / 100) * Math.min(l, 1 - l);
  const channel = (offset: number) => {
    const k = (offset + h) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
  };
  return { r: channel(0), g: channel(8), b: channel(4) };
}

// Preserve the original palette even where a brand stop is unsafe for small labels.
export function interactionTokens(t: Record<string, string>) {
  const surfaces = [t.bg, t.surface, t['surface-raised'], t['bg-elev'], t['accent-quiet']];
  const choose = (role: string, options: string[], backgrounds: string[], minimum = MINIMUM.text) => {
    const result = options.find((color) => backgrounds.every((bg) => ratio(rgb(color), rgb(bg)) >= minimum));
    if (!result) throw new Error(`No readable interaction color for ${role} on ${backgrounds.join(', ')}`);
    return result;
  };
  const onAction = t['on-accent'];
  const action = (role: string, candidates: string[]) => {
    const readable = candidates.filter((color) => ratio(rgb(color), rgb(onAction)) >= MINIMUM.text);
    return choose(role, readable, surfaces, MINIMUM['non-text']);
  };
  const fill = action('action', [t['action-stop'] ?? t.accent, t.accent, t['accent-hover'], t.fg]);
  const hover = fill === t['accent-hover'] ? [t.fg] : [t['accent-hover'], t.fg];
  return {
    link: choose('link', [t['accent-fg'], t.fg], surfaces),
    'link-hover': choose('link-hover', [t.fg], surfaces),
    'focus-ring': choose('focus-ring', [t.ring, t['accent-fg'], t.fg], surfaces, MINIMUM['non-text']),
    action: fill,
    'action-hover': action('action-hover', hover),
    'action-pressed': action('action-pressed', [t.fg]),
    'on-action': onAction,
    'disabled-bg': t['bg-elev'],
    'disabled-fg': choose('disabled-fg', [t['fg-muted'], t.fg], [t['bg-elev']]),
  };
}

// Text roles go out as they are, so a stop that is too weak stops the export instead of being replaced in silence.
export function checkText(t: Record<string, string>) {
  for (const role of ['fg', 'fg-muted', 'fg-subtle'])
    for (const surface of ['bg', 'surface', 'surface-raised', 'bg-elev', 'accent-quiet'])
      if (ratio(rgb(t[role]), rgb(t[surface])) < MINIMUM.text) throw new Error(`Unreadable text: ${role} on ${surface}`);
}

const CANDIDATES = '/*! Candidate values, not approved brand values until the brand owner confirms them: --link-hover, --action-hover and --action-pressed, light and dark. */';

const forced = {
  bg: 'Canvas',
  'bg-elev': 'Canvas',
  surface: 'Canvas',
  'surface-raised': 'Canvas',
  fg: 'CanvasText',
  'fg-muted': 'CanvasText',
  'fg-subtle': 'CanvasText',
  border: 'CanvasText',
  'border-strong': 'CanvasText',
  link: 'LinkText',
  'link-hover': 'LinkText',
  ring: 'Highlight',
  'focus-ring': 'Highlight',
  action: 'Highlight',
  'action-hover': 'Highlight',
  'action-pressed': 'Highlight',
  'on-action': 'HighlightText',
  'disabled-bg': 'Canvas',
  'disabled-fg': 'GrayText',
  'shadow-card': 'none',
  'shadow-raised': 'none',
};

function declarations(tokens: Record<string, string>, priority = '') {
  return Object.entries(tokens)
    .map(([key, value]) => `  --${key}: ${value}${priority};`)
    .join('\n');
}

export function staticSource(skin: StaticSkin) {
  const sourcePath = 'src/design-tokens.ts';
  if (skin === 'aurora' || skin === 'docs-aqua') {
    return {
      sourceRepository: 'Cura-OS/curaos-docs-site',
      sourceCommit: '795da6c3c045483822fe66bb8267180da10602ad',
      sourcePath,
      sourceBlob: '731984278fd40c7d0d67d5602976350797ef1460',
    };
  }
  return {
    sourceRepository: 'Cura-OS/curaos-website',
    sourceCommit: '3b5a482ffe7b1060c0250978ac27f4c8e8f328db',
    sourcePath,
    sourceBlob: 'd4f7c9dfaf8a84ffbfd12ba52fe04cea1a99393b',
  };
}

/** One standalone sheet per skin. Explicit root mode wins over the OS preference. */
export function staticCss(skin: StaticSkin): string {
  const light = staticTokens(skin, 'light');
  const dark = staticTokens(skin, 'dark');
  checkText(light);
  checkText(dark);
  const block = (selector: string, mode: StaticMode, tokens: Record<string, string>) =>
    `${selector} {\n  color-scheme: ${mode};\n${declarations({ ...tokens, ...interactionTokens(tokens) })}\n}`;
  const durations = Object.keys(light).filter((key) => /^(motion-|dur-)/.test(key));
  const reduced = Object.fromEntries(durations.map((key) => [key, '0ms']));
  const { sourceRepository, sourceCommit, sourcePath, sourceBlob } = staticSource(skin);
  const source = `${sourceRepository.split('/')[1]}@${sourceCommit.slice(0, 8)}:${sourcePath} (blob ${sourceBlob})`;
  return [
    `/*! Rice UI static skin: ${skin}. Adapted by Rice UI from ${source}, Apache-2.0. */`,
    ...(skin === 'docs-aqua' ? [CANDIDATES] : []),
    block(':root', 'light', light),
    block(':root[data-mode="dark"]', 'dark', dark),
    `@media (prefers-color-scheme: dark) {\n${block(':root:not([data-mode])', 'dark', dark)}\n}`,
    ':focus-visible { outline: 2px solid var(--focus-ring); outline-offset: 3px; }',
    `@media (prefers-reduced-motion: reduce) {\n:root {\n${declarations(reduced, ' !important')}\n}\n}`,
    `@media (forced-colors: active) {\n:root {\n${declarations(forced, ' !important')}\n}\n}`,
    '',
  ].join('\n');
}
