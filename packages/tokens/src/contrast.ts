import { oklchToRgba } from './native.ts';

// WCAG 2.2 contrast math for the token contract. Colors arrive as the authored oklch() strings, are
// converted to sRGB the same way the native build converts them, and translucent colors are composited over
// a named backdrop before the ratio is taken (a soft tint is only ever drawn over a surface).

export type Rgb = { r: number; g: number; b: number };
export type Rgba = Rgb & { a: number };

const RGBA = /^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/;

const HEX = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i;

// parseColor reads the color forms the generator writes: oklch() (the rice palettes) and, from brand overlays,
// sRGB #rrggbb and rgba().
export function parseColor(value: string): Rgba {
  const hex = HEX.exec(value.trim());
  if (hex) return { r: Number.parseInt(hex[1], 16), g: Number.parseInt(hex[2], 16), b: Number.parseInt(hex[3], 16), a: 1 };
  const rgba = RGBA.exec(value.trim().startsWith('rgba(') ? value.trim() : oklchToRgba(value));
  if (!rgba) throw new Error(`cannot read color: ${value}`);
  return { r: Number(rgba[1]), g: Number(rgba[2]), b: Number(rgba[3]), a: Number(rgba[4]) };
}

// over composites a translucent color on an opaque backdrop.
export function over(top: Rgba, backdrop: Rgb): Rgb {
  const mix = (t: number, b: number) => Math.round(t * top.a + b * (1 - top.a));
  return { r: mix(top.r, backdrop.r), g: mix(top.g, backdrop.g), b: mix(top.b, backdrop.b) };
}

const channel = (v: number) => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

export const luminance = ({ r, g, b }: Rgb) => 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);

export function ratio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

export type PairKind = 'text' | 'large' | 'non-text';

// Minimum ratios: body text 4.5; large text and non-text marks (borders, focus rings, chart series) 3.
export const MINIMUM: Record<PairKind, number> = { text: 4.5, large: 3, 'non-text': 3 };

export type Pair = { kind: PairKind; fg: string; bg: string; over: string };

// ContrastFile is design/contrast.json: groups of pairs, each with a note saying what it covers.
export type ContrastFile = { groups: { note: string; pairs: string[] }[] };

// parsePairs reads the pair list of design/contrast.json: one pair per string,
//   <kind> <foreground role> <background role> [over <backdrop role>]
// where kind is text, large or non-text. A translucent role is composited over its backdrop (default
// surface) before measuring.
export function parsePairs(file: ContrastFile): Pair[] {
  if (!Array.isArray(file?.groups)) throw new Error('contrast.json: no groups');
  const pairs: Pair[] = [];
  for (const raw of file.groups.flatMap((g) => g.pairs)) {
    const line = raw.trim();
    const m = /^(text|large|non-text)\s+([a-z0-9-]+)\s+([a-z0-9-]+)(?:\s+over\s+([a-z0-9-]+))?$/.exec(line);
    if (!m) throw new Error(`contrast.json: cannot read "${line}"`);
    pairs.push({ kind: m[1] as PairKind, fg: m[2], bg: m[3], over: m[4] ?? 'surface' });
  }
  return pairs;
}

export type Measured = { pair: Pair; ratio: number; minimum: number };

// measure resolves a pair against one role map (the camelCase keys of themes[theme][mode]).
export function measure(pair: Pair, roles: Record<string, string | number>): Measured {
  const camel = (name: string) => name.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
  const get = (name: string) => {
    const value = roles[camel(name)];
    if (typeof value !== 'string') throw new Error(`role ${name} is not a color`);
    return parseColor(value);
  };
  const base = opaque(get(pair.over));
  const bg = over(get(pair.bg), base);
  const fg = over(get(pair.fg), bg);
  return { pair, ratio: ratio(fg, bg), minimum: MINIMUM[pair.kind] };
}

const opaque = ({ r, g, b }: Rgba): Rgb => ({ r, g, b });
