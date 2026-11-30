import type { Direction } from './i18n.js';

// The typed icon registry (docs/icons.md). One glyph table serves the web renderer (inline SVG) and the native renderer
// (react-native-svg), so an icon name means the same drawing on every platform. Glyphs are path data only: no color, no
// platform module and no JSX. Every path paints with the current color (web `currentColor`, native the tone's theme
// color), so a glyph never carries a color literal.
//
// Direction: a `logical` glyph points along the reading direction (back, previous, next, disclosure, forward) and is
// mirrored in right-to-left layouts; every other glyph is `physical` and is drawn as it is.
//
// Products add glyphs with registerIcons and name them in the type system by augmenting IconRegistry:
//
//   declare module '@moabualruz/rice-ui-core/icons' { interface IconRegistry { 'ship': true } }
//   registerIcons({ ship: { viewBox: [0, 0, 24, 24], paths: [{ d: '...' }] } });

/**
 * A paint: `true` is the current color (the icon tone), a string is a fixed color of a product set (a design file export),
 * and `{ gradient }` names one of the glyph's gradients.
 */
export type IconPaint = true | string | { gradient: string };

export type IconPath = {
  d: string;
  /** Fill the shape. `true` fills with the current color. Default: no fill. */
  fill?: boolean | IconPaint;
  /** Stroke the outline. `true` strokes with the current color. Default: stroked with the current color when not filled. */
  stroke?: boolean | IconPaint;
  /** Overrides the glyph stroke width for this path. */
  strokeWidth?: number;
  /** SVG stroke dash pattern ("2.5 2"). */
  dash?: string;
  fillRule?: 'nonzero' | 'evenodd';
  /** An SVG transform list; a product export flattens its groups into it. */
  transform?: string;
  opacity?: number;
  /** Names one of the glyph's clips. */
  clip?: string;
};

export type IconGradientStop = { offset: number; color: string; opacity?: number };

export type IconGradient = (
  | { type: 'linear'; x1: number; y1: number; x2: number; y2: number }
  | { type: 'radial'; cx: number; cy: number; r: number; fx?: number; fy?: number }
) & {
  stops: readonly IconGradientStop[];
  /** Default `objectBoundingBox` (coordinates from 0 to 1 over the shape). */
  units?: 'objectBoundingBox' | 'userSpaceOnUse';
  transform?: string;
};

export type IconClip = { d: string; transform?: string };

export type IconGlyph = {
  viewBox: readonly [number, number, number, number];
  paths: readonly IconPath[];
  /** `logical` mirrors in right-to-left layouts. Default `physical`. */
  direction?: 'physical' | 'logical';
  /** Stroke width of the paths in viewBox units. Default 1.6. */
  strokeWidth?: number;
  /** Round line caps and joins. Default true. */
  round?: boolean;
  /** Gradients the paths name with `{ gradient: id }`. */
  gradients?: Readonly<Record<string, IconGradient>>;
  /** Clip shapes the paths name with `clip: id`. */
  clips?: Readonly<Record<string, IconClip>>;
};

/** The colors an icon may take, each a token role; `current` inherits the surrounding text color. */
export const iconTones = ['current', 'fg', 'muted', 'accent', 'success', 'warn', 'danger', 'info'] as const;
export type IconTone = (typeof iconTones)[number];

// The rice-ui sprite set: status marks s-<tone> (five distinct shapes, so color is never the only cue) and controls
// i-<name> in a 16 unit box. Kept under their original names so existing callers render the same drawings.
const sprite = {
  's-success': { viewBox: [0, 0, 10, 10], round: false, paths: [{ d: 'M1 5a4 4 0 1 0 8 0a4 4 0 1 0-8 0Z', fill: true }] },
  's-info': {
    viewBox: [0, 0, 10, 10],
    round: false,
    strokeWidth: 1.4,
    paths: [{ d: 'M1.1 5a3.9 3.9 0 1 0 7.8 0a3.9 3.9 0 1 0-7.8 0Z' }, { d: 'M5 1.1a3.9 3.9 0 0 1 0 7.8z', fill: true }],
  },
  's-warn': { viewBox: [0, 0, 10, 10], round: false, paths: [{ d: 'M5 .8 9.2 5 5 9.2.8 5z', fill: true }] },
  's-danger': { viewBox: [0, 0, 10, 10], round: false, paths: [{ d: 'M2 1h6a1 1 0 0 1 1 1v6a1 1 0 0 1-1 1H2a1 1 0 0 1-1-1V2a1 1 0 0 1 1-1Z', fill: true }] },
  's-neutral': { viewBox: [0, 0, 10, 10], round: false, strokeWidth: 1.4, paths: [{ d: 'M1.1 5a3.9 3.9 0 1 0 7.8 0a3.9 3.9 0 1 0-7.8 0Z' }] },
  'i-chev': { viewBox: [0, 0, 16, 16], strokeWidth: 1.8, paths: [{ d: 'm6 3.5 4.5 4.5L6 12.5' }] },
  'i-check': { viewBox: [0, 0, 16, 16], strokeWidth: 1.8, paths: [{ d: 'm3.5 8.5 3 3 6-7' }] },
  'i-open': { viewBox: [0, 0, 16, 16], paths: [{ d: 'M2.5 8a5.5 5.5 0 1 0 11 0a5.5 5.5 0 1 0-11 0Z', dash: '2.5 2' }] },
  'i-search': { viewBox: [0, 0, 16, 16], paths: [{ d: 'M2.5 7a4.5 4.5 0 1 0 9 0a4.5 4.5 0 1 0-9 0ZM10.5 10.5l3 3' }] },
  'i-sun': {
    viewBox: [0, 0, 16, 16],
    paths: [{ d: 'M5 8a3 3 0 1 0 6 0a3 3 0 1 0-6 0ZM8 1.5v1.5M8 13v1.5M1.5 8H3M13 8h1.5M3.4 3.4l1 1M11.6 11.6l1 1M3.4 12.6l1-1M11.6 4.4l1-1' }],
  },
  'i-moon': { viewBox: [0, 0, 16, 16], paths: [{ d: 'M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5z' }] },
  'i-x': { viewBox: [0, 0, 16, 16], strokeWidth: 1.8, paths: [{ d: 'm4 4 8 8M12 4l-8 8' }] },
  'i-menu': { viewBox: [0, 0, 16, 16], paths: [{ d: 'M2.5 4h11M2.5 8h11M2.5 12h11' }] },
  'i-empty': { viewBox: [0, 0, 28, 28], strokeWidth: 1.8, paths: [{ d: 'M4 12a8 8 0 1 0 16 0a8 8 0 1 0-16 0ZM18 18l7 7M8.5 12h7' }] },
  'i-graph': {
    viewBox: [0, 0, 16, 16],
    paths: [
      {
        d: 'M2.2 4a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0ZM10.2 4.5a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0ZM6.2 12a1.8 1.8 0 1 0 3.6 0a1.8 1.8 0 1 0-3.6 0ZM5.6 4.1h4.6M4.9 5.6l2.2 4.8M11.1 6.1l-2.2 4.3',
      },
    ],
  },
  'i-order': {
    viewBox: [0, 0, 16, 16],
    paths: [{ d: 'M7 4h7M7 8h7M7 12h7' }, { d: 'M2.5 3 3.5 2.5v3M2.3 7.3a1 1 0 0 1 1.7.7c0 .8-1.7 1.5-1.7 2H4', strokeWidth: 1.2 }],
  },
  'i-activity': { viewBox: [0, 0, 16, 16], paths: [{ d: 'M1.5 8.5h3l2-5 3 9 2-4h3' }] },
  'i-config': {
    viewBox: [0, 0, 16, 16],
    paths: [
      { d: 'M3 3v10M8 3v10M13 3v10' },
      {
        d: 'M1.4 10a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0ZM6.4 5.5a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0ZM11.4 9a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0Z',
        fill: true,
        stroke: true,
      },
    ],
  },
  'i-plus': { viewBox: [0, 0, 16, 16], strokeWidth: 1.8, paths: [{ d: 'M8 3v10M3 8h10' }] },
  'i-copy': {
    viewBox: [0, 0, 16, 16],
    paths: [
      {
        d: 'M6.5 5h5.5a1.5 1.5 0 0 1 1.5 1.5V12a1.5 1.5 0 0 1-1.5 1.5H6.5A1.5 1.5 0 0 1 5 12V6.5A1.5 1.5 0 0 1 6.5 5ZM11 5V3.5A1 1 0 0 0 10 2.5H3.5a1 1 0 0 0-1 1V10a1 1 0 0 0 1 1H5',
      },
    ],
  },
  'i-alert': { viewBox: [0, 0, 16, 16], paths: [{ d: 'M2 8a6 6 0 1 0 12 0a6 6 0 1 0-12 0ZM8 4.8v3.6M8 11v.1' }] },
  'i-link': {
    viewBox: [0, 0, 16, 16],
    paths: [{ d: 'M6.5 9.5 9.5 6.5M7 4.5 8.3 3.2a2.7 2.7 0 0 1 3.8 3.8L10.8 8.3M9 11.5 7.7 12.8a2.7 2.7 0 0 1-3.8-3.8L5.2 7.7' }],
  },
  'i-external': { viewBox: [0, 0, 16, 16], paths: [{ d: 'M9 2.5h4.5V7M13.5 2.5 7.5 8.5M12 10v2.5a1 1 0 0 1-1 1H3.5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1H6' }] },
} as const satisfies Record<string, IconGlyph>;

// The general set: hand-drawn single contours in a 24 unit box with round 1.6 strokes, moved from AirFVR's code icon
// set (drawn in code, not taken from a design file). `more` is a filled contour.
const codePaths = {
  edit: 'm16 3 5 5-12 12-6 1 1-6Zm-2 2 5 5',
  filter: 'M3 5h18l-7 8v6l-4 2v-8Z',
  shield: 'M12 2 3 6v6c0 5 4 8 9 10 5-2 9-5 9-10V6Zm-4 10 3 3 5-6',
  document: 'M5 3h9l5 5v13H5Zm9 0v6h5M8 13h8M8 17h6',
  location: 'M12 22s8-7 8-13a8 8 0 1 0-16 0c0 6 8 13 8 13Zm0-10a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z',
  logout: 'M10 4H4v16h6m5-13 5 5-5 5M8 12h12',
  plus: 'M12 4v16M4 12h16',
  flag: 'M5 22V3m0 1c5-4 9 4 14 0v10c-5 4-9-4-14 0',
  'chevron-left': 'M15 18l-6-6 6-6',
  'chevron-down': 'm6 9 6 6 6-6',
  camera: 'M3 7h4l2-3h6l2 3h4v13H3ZM16 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  map: 'm3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3ZM9 3v15M15 6v15',
  'upload-cloud': 'M7 18H6a4 4 0 1 1 .5-7.97A6 6 0 0 1 18 9.1a4.5 4.5 0 0 1 0 8.9h-1M12 20V10m-4 4 4-4 4 4',
  play: 'M9 5l10 7-10 7Z',
  bell: 'M5 17h14l-2-3V9a5 5 0 0 0-10 0v5Zm5 3h4',
  home: 'M3 10 12 3l9 7v10h-6v-7H9v7H3Z',
  package: 'm3 7 9-4 9 4-9 4Zm0 0v10l9 4 9-4V7M12 11v10',
  wallet: 'M3 6h17v14H3V6Zm0 0V4h14v2m3 5h-6v5h6',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8ZM4 21v-2a8 8 0 0 1 16 0v2',
  arrow: 'M3 12h18m-6-6 6 6-6 6',
  trip: 'm3 12 8-2V4l2-1 2 1v6l8 2v2l-8-1v6l3 2v1l-5-1-5 1v-1l3-2v-6l-8 1Z',
  chat: 'M3 4h18v13H9l-6 4V4Z',
  check: 'm4 12 5 5L20 6',
  search: 'M10 17a7 7 0 1 0 0-14 7 7 0 0 0 0 14Zm5-2 6 6',
  settings: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2',
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'm6 6 12 12M18 6 6 18',
  minus: 'M4 12h16',
  chevron: 'm9 6 6 6-6 6',
  calendar: 'M4 5h16v16H4ZM4 9h16M8 3v4M16 3v4M8 13h2M14 13h2M8 17h2',
  scan: 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M7 12h10',
  download: 'M12 3v12m-4-4 4 4 4-4M4 17v4h16v-4',
  info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 11v6M12 7h.01',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 6v6l4 3',
  message: 'M3 4h18v13H9l-6 4V4ZM7 8h10M7 12h7',
  phone: 'M4 3h4l2 5-3 2a17 17 0 0 0 7 7l2-3 5 2v4c-9 3-20-8-17-17Z',
  fingerprint: 'M5 13v-2a7 7 0 0 1 14 0v3m-11 5v-8a4 4 0 0 1 8 0v6m-5 4v-10a1 1 0 0 1 2 0v7m-8-2v2m14-1v2',
  'arrow-left': 'M21 12H3m6-6-6 6 6 6',
  'arrow-right': 'M3 12h18m-6-6 6 6-6 6',
  'chevron-right': 'm9 6 6 6-6 6',
  'chevron-up': 'm6 15 6-6 6 6',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  swap: 'M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4',
  face: 'M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5M8 10h.01M16 10h.01M8 15c2 3 6 3 8 0',
  more: 'M3.5 12a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M10.5 12a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0M17.5 12a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0',
  delete: 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M9 10v7M15 10v7',
  alert: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20ZM12 11v6M12 7h.01',
  'sort-ascending': 'm6 15 6-6 6 6',
  'sort-descending': 'm6 9 6 6 6-6',
  'selection-empty': 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z',
  'eye-off': 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z M3 3l18 18',
  'format-bold': 'M7 4h6a4 4 0 0 1 0 8H7V4Zm0 8h7a4 4 0 0 1 0 8H7v-8',
  'format-italic': 'M10 4h8M6 20h8M14 4l-4 16',
  'format-underline': 'M6 4v7a6 6 0 0 0 12 0V4M4 21h16',
  emoji: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM8 9h.01M16 9h.01M8 14a4 4 0 0 0 8 0',
  link: 'M9 15l6-6M8 16l-2 2a4 4 0 0 1-6-6l4-4M16 8l2-2a4 4 0 0 1 6 6l-4 4',
  list: 'M8 6h12M8 12h12M8 18h12M3 6h1M3 12h1M3 18h1',
  align: 'M4 5h16M4 10h10M4 15h16M4 20h10',
  undo: 'M9 5l-5 5 5 5M4 10h9a6 6 0 0 1 6 6',
  redo: 'M15 5l5 5-5 5M20 10h-9a6 6 0 0 0-6 6',
  reorder: 'M5 10h14M5 14h14',
  'fit-view': 'M8 3H5a2 2 0 0 0-2 2v3m13-5h3a2 2 0 0 1 2 2v3M8 21H5a2 2 0 0 1-2-2v-3m13 5h3a2 2 0 0 0 2-2v-3',
  lock: 'M7 11h10a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1Z M8 11V8a4 4 0 0 1 8 0v3',
  unlock: 'M7 11h10a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1Z M8 11V8a4 4 0 0 1 7.46-2',
} as const;

type CodeName = keyof typeof codePaths;
const code = Object.fromEntries(
  Object.entries(codePaths).map(([name, d]): [string, IconGlyph] => [name, { viewBox: [0, 0, 24, 24], paths: [name === 'more' ? { d, fill: true, stroke: false } : { d }] }]),
) as Record<CodeName, IconGlyph>;

// Logical names: drawn for left-to-right reading and mirrored in right-to-left. Back and previous point toward the start
// of the line, next and disclosure toward its end, forward is the reading-order arrow.
const logical = (d: string): IconGlyph => ({ viewBox: [0, 0, 24, 24], paths: [{ d }], direction: 'logical' });
const directional = {
  back: logical(codePaths['chevron-left']),
  previous: logical(codePaths['chevron-left']),
  next: logical(codePaths['chevron-right']),
  disclosure: logical(codePaths['chevron-right']),
  forward: logical(codePaths.arrow),
} as const;

/** Every glyph the kit ships, by name. */
export const kitGlyphs: Readonly<Record<KitIconName, IconGlyph>> = { ...sprite, ...code, ...directional };

export type KitIconName = keyof typeof sprite | CodeName | keyof typeof directional;

/**
 * Products augment this interface with the names they register, so their names type check:
 * `declare module '@moabualruz/rice-ui-core/icons' { interface IconRegistry { ship: true } }`.
 */
// biome-ignore lint/suspicious/noEmptyInterface: an empty interface is the augmentation point for product icon names.
export interface IconRegistry {}

/** Every icon name: the kit set plus the names products declared in IconRegistry. */
export type IconName = KitIconName | Extract<keyof IconRegistry, string>;

const registered = new Map<string, IconGlyph>();

/** registerIcons adds (or replaces) product glyphs; it returns a function that removes them again. */
export function registerIcons(glyphs: Readonly<Record<string, IconGlyph>>): () => void {
  const before = new Map(Object.keys(glyphs).map((name) => [name, registered.get(name)]));
  for (const [name, glyph] of Object.entries(glyphs)) registered.set(name, glyph);
  return () => {
    for (const [name, previous] of before) {
      if (previous) registered.set(name, previous);
      else registered.delete(name);
    }
  };
}

/** iconGlyph returns the glyph of a name: a registered product glyph first, then the kit set. */
export function iconGlyph(name: string): IconGlyph | undefined {
  return registered.get(name) ?? (Object.hasOwn(kitGlyphs, name) ? kitGlyphs[name as KitIconName] : undefined);
}

/** isIconName is true for a kit name or a registered product name. */
export function isIconName(name: string): name is IconName {
  return iconGlyph(name) !== undefined;
}

export type ResolvedIcon = { glyph: IconGlyph; mirrored: boolean };

/** resolveIcon returns the glyph and whether it is drawn mirrored in the given direction; undefined for an unknown name. */
export function resolveIcon(name: string, direction: Direction): ResolvedIcon | undefined {
  const glyph = iconGlyph(name);
  return glyph ? { glyph, mirrored: direction === 'rtl' && glyph.direction === 'logical' } : undefined;
}

/** The SVG transform that mirrors a glyph inside its own viewBox. */
export function mirrorTransform(glyph: IconGlyph): string {
  const [x, , width] = glyph.viewBox;
  return `translate(${2 * x + width} 0) scale(-1 1)`;
}

export type PlanOptions = {
  /** Prefix of the gradient and clip ids, unique per rendered icon (a sanitized React useId). */
  idPrefix?: string;
  /** Repaint fixed colors and gradients with `color` too (an explicit tone on a multi-color glyph). Default false. */
  repaint?: boolean;
};

const idPart = (value: string) => value.replace(/[^A-Za-z0-9_-]/g, '');

function paintOf(paint: boolean | IconPaint | undefined, color: string, glyph: IconGlyph, prefix: string, repaint: boolean): string {
  if (paint === undefined || paint === false) return 'none';
  if (paint === true || repaint) return color;
  if (typeof paint === 'string') return paint;
  return glyph.gradients && Object.hasOwn(glyph.gradients, paint.gradient) ? `url(#${prefix}g-${idPart(paint.gradient)})` : color;
}

/** The SVG attributes of one path: paints, stroke geometry, fill rule, transform, opacity and clip. */
export function pathPaint(glyph: IconGlyph, path: IconPath, color: string, options: PlanOptions = {}) {
  const prefix = options.idPrefix ?? '';
  const repaint = options.repaint ?? false;
  const strokePaint = path.stroke ?? (path.fill ? undefined : true);
  const stroked = strokePaint !== undefined && strokePaint !== false;
  const round = glyph.round ?? true;
  return {
    fill: paintOf(path.fill, color, glyph, prefix, repaint),
    stroke: paintOf(strokePaint, color, glyph, prefix, repaint),
    strokeWidth: stroked ? (path.strokeWidth ?? glyph.strokeWidth ?? 1.6) : undefined,
    strokeLinecap: stroked && round ? ('round' as const) : undefined,
    strokeLinejoin: stroked && round ? ('round' as const) : undefined,
    strokeDasharray: path.dash,
    fillRule: path.fillRule,
    transform: path.transform,
    opacity: path.opacity,
    clipPath: path.clip && glyph.clips && Object.hasOwn(glyph.clips, path.clip) ? `url(#${prefix}c-${idPart(path.clip)})` : undefined,
  };
}

export type PlannedGradient = {
  id: string;
  type: 'linear' | 'radial';
  /** SVG gradient attributes (x1, y1, x2, y2 or cx, cy, r, fx, fy, gradientUnits, gradientTransform). */
  attributes: Record<string, string | number>;
  stops: readonly { offset: number; stopColor: string; stopOpacity: number }[];
};

export type GlyphPlan = {
  gradients: PlannedGradient[];
  clips: { id: string; d: string; transform?: string }[];
  paths: (ReturnType<typeof pathPaint> & { d: string })[];
};

/**
 * planGlyph turns a glyph into what an SVG renderer draws: the gradient and clip definitions with ids unique to the
 * rendered icon, and every path with its resolved paints. Both renderers draw exactly this plan, so a product set looks
 * the same on the web and on native. With `repaint` (an explicit tone) every paint, fixed or gradient, becomes `color`.
 */
export function planGlyph(glyph: IconGlyph, color: string, options: PlanOptions = {}): GlyphPlan {
  const prefix = options.idPrefix ?? '';
  const repaint = options.repaint ?? false;
  const gradients = repaint
    ? []
    : Object.entries(glyph.gradients ?? {}).map(([name, g]): PlannedGradient => {
        const shape: Record<string, number> =
          g.type === 'linear'
            ? { x1: g.x1, y1: g.y1, x2: g.x2, y2: g.y2 }
            : { cx: g.cx, cy: g.cy, r: g.r, ...(g.fx === undefined ? {} : { fx: g.fx }), ...(g.fy === undefined ? {} : { fy: g.fy }) };
        return {
          id: `${prefix}g-${idPart(name)}`,
          type: g.type,
          attributes: { ...shape, gradientUnits: g.units ?? 'objectBoundingBox', ...(g.transform ? { gradientTransform: g.transform } : {}) },
          stops: g.stops.map((stop) => ({ offset: stop.offset, stopColor: stop.color, stopOpacity: stop.opacity ?? 1 })),
        };
      });
  const clips = Object.entries(glyph.clips ?? {}).map(([name, clip]) => ({ id: `${prefix}c-${idPart(name)}`, d: clip.d, transform: clip.transform }));
  const paths = glyph.paths.map((path) => ({ d: path.d, ...pathPaint(glyph, path, color, options) }));
  return { gradients, clips, paths };
}

/** iconIdPrefix makes a React useId value safe as an SVG id prefix. */
export function iconIdPrefix(id: string): string {
  return `ri${idPart(id)}-`;
}

/** iconSize returns a usable size: a positive finite number, otherwise the default. */
export function iconSize(size: number | undefined, fallback = 16): number {
  return size !== undefined && Number.isFinite(size) && size > 0 ? size : fallback;
}
