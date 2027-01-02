import { type DensityName, densities, type PlatformName, platforms, scales, type ThemeMode, type ThemeName, themes } from './values.ts';

// The React Native view of the one token source. React Native's color parser does not take oklch(), so
// every oklch() in the generated plain values (including those inside shadow strings) becomes an
// rgba() string once, here. Lengths and times are already numbers in values.ts.

const OKLCH = /oklch\(\s*([\d.]+)\s+([\d.]+)\s+(-?[\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)/g;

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

// toNative rewrites every oklch() inside a token value; other values (sRGB hex and rgba() from a brand overlay,
// numbers) are returned as they are, since React Native reads them directly.
export const toNative = <T extends string | number>(value: T): T => (typeof value === 'string' ? (value.replace(OKLCH, (c) => oklchToRgba(c)) as T) : value);

const FONT_ROLES = ['fontBody', 'fontDisplay', 'fontMono', 'avatarFont'] as const;

// React Native takes one family per text style, not a CSS stack: resolve a stack to its first family, unquoted,
// including a quoted family that holds spaces or commas. Other roles keep their CSS strings.
function firstFamily(stack: string): string {
  const s = stack.trim();
  const quote = s[0];
  if (quote !== '"' && quote !== "'") {
    const comma = s.indexOf(',');
    return (comma === -1 ? s : s.slice(0, comma)).trim();
  }
  let family = '';
  for (let i = 1; i < s.length; i++) {
    const c = s[i];
    if (c === '\\' && i + 1 < s.length) family += s[++i];
    else if (c === quote) break;
    else family += c;
  }
  return family;
}

type Widen<T> = { -readonly [K in keyof T]: T[K] extends number ? number : string };
export type NativeTheme = Widen<typeof scales & (typeof themes)[ThemeName][ThemeMode]>;

// BrandValues is what a product brand overlay changes, per category; `rice-tokens brand` generates it from the
// product's DTCG overlay file (see packages/tokens/README.md). Only the changed tokens are present.
export type BrandValues = {
  readonly name: string;
  readonly scales: Readonly<Record<string, string | number>>;
  readonly themes: Readonly<Record<string, Readonly<Partial<Record<ThemeMode, Readonly<Record<string, string | number>>>>>>>;
  readonly platforms?: Readonly<Record<string, Readonly<Record<string, Readonly<Record<string, number>>>>>>;
  readonly densities: Readonly<Record<string, Readonly<Record<string, string | number>>>>;
};

// The native platform values come from the token source: the platforms extension of the density tokens
// (design/tokens/density/*.tokens.json, values.ts platforms[density][platform]), 44 pt for iOS (Human Interface
// Guidelines) and 48 dp for Android (Material). The web keeps its density values (24 px compact, the WCAG 2.2 minimum).
// NATIVE_TARGET_MIN is the smallest platform targetMin over the densities: no density or brand may go below it, so
// targetMin is raised to it last.
export type NativePlatform = PlatformName;
export const NATIVE_TARGET_MIN = Object.fromEntries(
  (Object.keys(platforms.comfortable) as NativePlatform[]).map((p) => [p, Math.min(...Object.values(platforms).map((d) => d[p].targetMin))]),
) as Record<NativePlatform, number>;

export type NativeThemeOptions = {
  density?: DensityName;
  brand?: BrandValues;
  /** The platform whose target floor applies; android (the larger floor) when not given. */
  platform?: NativePlatform;
};

// nativeTheme is the plain React Native style object for one theme and mode: the shared scales (numbers for px
// and ms), the density's control sizes, then the role map, each overlaid by the brand's changes, colors converted
// for React Native and font roles resolved to their first family. The order is the resolver's: base, theme, brand,
// mode, density.
export function nativeTheme(theme: ThemeName, mode: ThemeMode, { density = 'comfortable', brand, platform = 'android' }: NativeThemeOptions = {}): NativeTheme {
  const out: Record<string, string | number> = {};
  const layers = [
    scales,
    brand?.scales,
    themes[theme][mode],
    brand?.themes[theme]?.[mode],
    densities[density],
    platforms[density][platform],
    brand?.densities[density],
    brand?.platforms?.[density]?.[platform],
  ];
  for (const layer of layers) {
    for (const [k, v] of Object.entries(layer ?? {})) {
      // Native has no CSS root. Resolve standalone rem dimensions against the default 16-point root.
      out[k] = typeof v === 'string' && /^-?(?:\d+\.?\d*|\.\d+)rem$/.test(v) ? Number.parseFloat(v) * 16 : toNative(v as string | number);
    }
  }
  for (const k of FONT_ROLES) {
    const value = out[k];
    if (typeof value === 'string') out[k] = firstFamily(value);
  }
  if (typeof out.targetMin !== 'number' || !Number.isFinite(out.targetMin)) throw new Error('nativeTheme: targetMin must be a finite dimension');
  out.targetMin = Math.max(out.targetMin, platforms[density][platform].targetMin, NATIVE_TARGET_MIN[platform]);
  return out as NativeTheme;
}
