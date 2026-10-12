import { scales, type ThemeMode, type ThemeName, themes } from './values.ts';

// The React Native view of the one token source. React Native's color parser does not take oklch(), so
// every oklch() in the generated plain values (including those inside shadow strings) becomes an
// rgba() string once, here. Lengths and times are already numbers in values.ts.

const OKLCH = /oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)/g;

const encode = (linear: number) => {
  const c = Math.min(1, Math.max(0, linear));
  return Math.round(255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055));
};

// oklchToRgba converts one oklch(L C h / a) string to rgba(r, g, b, a) in sRGB (Bjorn Ottosson's OKLab matrices).
export function oklchToRgba(value: string): string {
  const m = new RegExp(OKLCH.source).exec(value.trim());
  if (!m) throw new Error(`not an oklch() color: ${value}`);
  const [l, c, h] = [Number(m[1]), Number(m[2]), (Number(m[3]) * Math.PI) / 180];
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l3 = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m3 = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s3 = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const r = encode(4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3);
  const g = encode(-1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3);
  const bl = encode(-0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3);
  return `rgba(${r}, ${g}, ${bl}, ${m[4] === undefined ? 1 : Number(m[4])})`;
}

// toNative rewrites every oklch() inside a token value; other values are returned as they are.
export const toNative = <T extends string | number>(value: T): T => (typeof value === 'string' ? (value.replace(OKLCH, (c) => oklchToRgba(c)) as T) : value);

type Widen<T> = { -readonly [K in keyof T]: T[K] extends number ? number : string };
export type NativeTheme = Widen<typeof scales & (typeof themes)[ThemeName][ThemeMode]>;

// nativeTheme is the plain React Native style object for one theme and mode: the shared scales (numbers for
// px and ms) overlaid by the role map, colors converted for React Native.
export function nativeTheme(theme: ThemeName, mode: ThemeMode): NativeTheme {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries({ ...scales, ...themes[theme][mode] })) out[k] = toNative(v as string | number);
  return out as NativeTheme;
}
