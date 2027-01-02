// A small reader for the W3C Design Tokens Format Module 2025.10 and its Resolver Module 2025.10, sized to
// what rice-ui generates from. It has no file system access: the caller passes a `read` function that returns
// the parsed JSON a `$ref` names, so the same code runs in the repository generator, in a product's build
// script and in tests.
//
// Supported: groups with inherited `$type`, `$description`, `$extensions`, `$deprecated`; tokens of type color
// (colorSpace srgb and oklch), dimension (px, rem), duration (ms, s), number, fontWeight, fontFamily,
// cubicBezier and shadow; curly brace aliases, also inside composite values; `$ref` JSON Pointers into the
// merged tree; resolver sets, modifiers, inputs with defaults and resolutionOrder. Anything else throws with
// the token path, so an unsupported file fails loudly instead of generating wrong CSS.
//
// rice-ui extensions live under `$extensions["dev.rice-ui"]`:
//   source: true   on a group: its tokens are values for aliases (palettes, density columns), never emitted;
//   unit: "em"     on a number token: a CSS unit the format has no dimension unit for (em, ch);
//   system: "..."  on a color token: the CSS system color (Highlight, CanvasText) forced colors substitutes;
//   platforms: { ios: <dimension>, android: <dimension> }  on a density dimension token: the native value per platform,
//                  which the plain values (values.ts) carry for React Native; the CSS keeps $value.

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };
export type JsonObject = { [key: string]: Json };
export type Reader = (ref: string) => Json;
export type Inputs = Record<string, string>;

export const EXTENSION = 'dev.rice-ui';

export type Source = { $ref: string } | JsonObject;
export type ResolverDocument = {
  version: string;
  name?: string;
  description?: string;
  sets?: Record<string, { description?: string; sources: Source[] }>;
  modifiers?: Record<string, { description?: string; contexts: Record<string, Source[]>; default?: string }>;
  resolutionOrder: { $ref: string }[];
};

export type Layer = { kind: 'set' | 'modifier'; name: string; context?: string; tree: JsonObject };

const isObject = (v: unknown): v is JsonObject => typeof v === 'object' && v !== null && !Array.isArray(v);
const isToken = (v: unknown): v is JsonObject => isObject(v) && '$value' in v;

// merge overlays one token tree on another: groups merge key by key, a token replaces the token at its path.
export function merge(target: JsonObject, source: JsonObject): JsonObject {
  const out: JsonObject = { ...target };
  for (const [key, value] of Object.entries(source)) {
    if (key === '$schema') continue;
    const prev = out[key];
    out[key] = isObject(prev) && isObject(value) && !isToken(prev) && !isToken(value) && !key.startsWith('$') ? merge(prev, value) : value;
  }
  return out;
}

function loadSource(source: Source, read: Reader): JsonObject {
  if (isObject(source) && typeof source.$ref === 'string' && Object.keys(source).length === 1) {
    const doc = read(source.$ref);
    if (!isObject(doc)) throw new Error(`resolver: ${source.$ref} is not a token document`);
    return doc;
  }
  return source as JsonObject;
}

// modifierInputs validates the inputs against the resolver and fills each modifier's default.
export function modifierInputs(resolver: ResolverDocument, inputs: Inputs = {}): Inputs {
  const modifiers = resolver.modifiers ?? {};
  for (const name of Object.keys(inputs)) if (!(name in modifiers)) throw new Error(`resolver: unknown modifier "${name}"`);
  const out: Inputs = {};
  for (const [name, modifier] of Object.entries(modifiers)) {
    const value = inputs[name] ?? modifier.default;
    if (value === undefined) throw new Error(`resolver: modifier "${name}" has no default and no input`);
    if (!(value in modifier.contexts)) throw new Error(`resolver: modifier "${name}" has no context "${value}"`);
    out[name] = value;
  }
  return out;
}

// layers lists what resolutionOrder applies for the inputs, one entry per set or selected modifier context.
export function layers(resolver: ResolverDocument, read: Reader, inputs: Inputs = {}): Layer[] {
  if (resolver.version !== '2025.10') throw new Error(`resolver: version ${resolver.version} is not 2025.10`);
  const chosen = modifierInputs(resolver, inputs);
  return resolver.resolutionOrder.map(({ $ref }) => {
    const set = /^#\/sets\/(.+)$/.exec($ref);
    const modifier = /^#\/modifiers\/(.+)$/.exec($ref);
    if (set) {
      const def = resolver.sets?.[set[1]];
      if (!def) throw new Error(`resolver: no set "${set[1]}"`);
      return { kind: 'set', name: set[1], tree: def.sources.reduce<JsonObject>((acc, s) => merge(acc, loadSource(s, read)), {}) };
    }
    if (modifier) {
      const def = resolver.modifiers?.[modifier[1]];
      if (!def) throw new Error(`resolver: no modifier "${modifier[1]}"`);
      const context = chosen[modifier[1]];
      return { kind: 'modifier', name: modifier[1], context, tree: def.contexts[context].reduce<JsonObject>((acc, s) => merge(acc, loadSource(s, read)), {}) };
    }
    throw new Error(`resolver: resolutionOrder entry ${$ref} is not a set or modifier reference`);
  });
}

export type Token = {
  path: string[];
  name: string;
  type: string;
  value: Json;
  extensions: JsonObject;
  description?: string;
  source: boolean;
};

const riceExtension = (node: JsonObject): JsonObject => {
  const ext = node.$extensions;
  return isObject(ext) && isObject(ext[EXTENSION]) ? ext[EXTENSION] : {};
};

// tokenPaths lists the dotted paths of the tokens in a tree (used to tell which layer introduced a token).
export function tokenPaths(tree: JsonObject, prefix: string[] = []): string[] {
  const out: string[] = [];
  for (const [key, value] of Object.entries(tree)) {
    if (key.startsWith('$') || !isObject(value)) continue;
    if (isToken(value)) out.push([...prefix, key].join('.'));
    else out.push(...tokenPaths(value, [...prefix, key]));
  }
  return out;
}

const ALIAS = /^\{([^{}]+)\}$/;

// flatten resolves a merged tree into its tokens: inherited types, source groups, aliases and JSON Pointers.
export function flatten(tree: JsonObject): Map<string, Token> {
  const raw = new Map<string, { node: JsonObject; path: string[]; type?: string; source: boolean }>();
  const walk = (node: JsonObject, path: string[], type: string | undefined, source: boolean) => {
    if ('$extends' in node) throw new Error(`tokens: $extends at ${path.join('.') || '(root)'} is not supported`);
    const groupType = typeof node.$type === 'string' ? node.$type : type;
    const groupSource = source || riceExtension(node).source === true;
    for (const [key, value] of Object.entries(node)) {
      if (key.startsWith('$') && key !== '$root') continue;
      if (!isObject(value)) throw new Error(`tokens: ${[...path, key].join('.')} is neither a group nor a token`);
      const at = key === '$root' ? path : [...path, key];
      if (isToken(value)) raw.set(at.join('.'), { node: value, path: at, type: typeof value.$type === 'string' ? value.$type : groupType, source: groupSource });
      else walk(value, at, groupType, groupSource);
    }
  };
  walk(tree, [], undefined, false);

  const done = new Map<string, Token>();
  const pointer = (ref: string): Json => {
    if (!ref.startsWith('#/')) throw new Error(`tokens: only local JSON Pointers are supported, not ${ref}`);
    let at: Json = tree;
    for (const part of ref
      .slice(2)
      .split('/')
      .map((p) => p.replace(/~1/g, '/').replace(/~0/g, '~'))) {
      if (!isObject(at) && !Array.isArray(at)) throw new Error(`tokens: pointer ${ref} does not resolve`);
      at = (at as Record<string, Json>)[part];
      if (at === undefined) throw new Error(`tokens: pointer ${ref} does not resolve`);
    }
    return at;
  };
  const resolveToken = (key: string, stack: string[]): Token => {
    const ready = done.get(key);
    if (ready) return ready;
    const entry = raw.get(key);
    if (!entry) throw new Error(`tokens: alias {${key}} names no token (from ${stack.at(-1) ?? 'the root'})`);
    if (stack.includes(key)) throw new Error(`tokens: alias cycle ${[...stack, key].join(' -> ')}`);
    let type = entry.type;
    const value = (v: Json): Json => {
      if (typeof v === 'string') {
        const alias = ALIAS.exec(v);
        if (!alias) return v;
        const target = resolveToken(alias[1], [...stack, key]);
        type ??= target.type;
        return target.value;
      }
      if (Array.isArray(v)) return v.map(value);
      if (isObject(v)) {
        if (typeof v.$ref === 'string' && Object.keys(v).length === 1) return value(pointer(v.$ref));
        return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, value(x)]));
      }
      return v;
    };
    const resolved = value(entry.node.$value);
    if (!type) throw new Error(`tokens: ${key} has no $type`);
    const ext = { ...riceExtension(entry.node) };
    // Density roles alias the brand's source dimensions. Keep platform overrides separate from the web value.
    const alias = typeof entry.node.$value === 'string' && ALIAS.exec(entry.node.$value);
    if (alias && alias[1].startsWith('density.')) {
      const overrides = resolveToken(alias[1], [...stack, key]).extensions.platforms;
      if (overrides !== undefined) {
        if (!isObject(overrides)) throw new Error(`tokens: ${key} platforms must be an object`);
        ext.platforms = { ...(isObject(ext.platforms) ? ext.platforms : {}), ...overrides };
        ext.sourcePlatforms = Object.keys(overrides);
      }
    }
    const token: Token = {
      path: entry.path,
      name: entry.path.join('-'),
      type,
      value: resolved,
      extensions: ext,
      description: typeof entry.node.$description === 'string' ? entry.node.$description : undefined,
      source: entry.source,
    };
    done.set(key, token);
    return token;
  };
  for (const key of raw.keys()) resolveToken(key, []);
  return new Map([...raw.keys()].map((k) => [k, done.get(k) as Token]));
}

// resolve applies a resolver for one set of inputs and returns the emitted tokens (source groups dropped)
// keyed by their CSS name, in document order.
export function resolve(resolver: ResolverDocument, read: Reader, inputs: Inputs = {}): Map<string, Token> {
  const tree = layers(resolver, read, inputs).reduce<JsonObject>((acc, l) => merge(acc, l.tree), {});
  const out = new Map<string, Token>();
  for (const token of flatten(tree).values()) if (!token.source) out.set(token.name, token);
  return out;
}

// ---------- values ----------

const num = (n: number) => String(Number(n.toFixed(6)));

type Color = { colorSpace: string; components: (number | 'none')[]; alpha?: number; hex?: string };

function asColor(value: Json, at: string): Color {
  if (!isObject(value) || typeof value.colorSpace !== 'string' || !Array.isArray(value.components)) throw new Error(`tokens: ${at} is not a color value`);
  return value as unknown as Color;
}

const channel = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);

// colorCss renders a color for CSS and React Native: oklch() as authored, sRGB as #rrggbb or rgba().
export function colorCss(value: Json, at = 'color'): string {
  const c = asColor(value, at);
  if (c.components.some((x) => typeof x !== 'number')) throw new Error(`tokens: ${at} uses "none" components, which rice-ui does not render`);
  const [a, b, d] = c.components as number[];
  const alpha = c.alpha ?? 1;
  if (c.colorSpace === 'oklch') return `oklch(${num(a)} ${num(b)} ${num(d)}${alpha === 1 ? '' : ` / ${num(alpha)}`})`;
  if (c.colorSpace === 'srgb') {
    if (alpha !== 1) return `rgba(${channel(a)}, ${channel(b)}, ${channel(d)}, ${num(alpha)})`;
    return `#${[a, b, d].map((x) => channel(x).toString(16).padStart(2, '0')).join('')}`;
  }
  throw new Error(`tokens: ${at} uses colorSpace ${c.colorSpace}; rice-ui renders srgb and oklch`);
}

function dimension(value: Json, at: string, units: string[]): { value: number; unit: string } {
  if (!isObject(value) || typeof value.value !== 'number' || typeof value.unit !== 'string' || !units.includes(value.unit))
    throw new Error(`tokens: ${at} is not a ${units.join(' or ')} value`);
  return { value: value.value, unit: value.unit };
}

const GENERIC = new Set([
  'serif',
  'sans-serif',
  'monospace',
  'cursive',
  'fantasy',
  'system-ui',
  'ui-serif',
  'ui-sans-serif',
  'ui-monospace',
  'ui-rounded',
  'math',
  'emoji',
  'fangsong',
]);
const family = (name: string) => (/\s/.test(name) && !GENERIC.has(name) ? `"${name}"` : name);

const WEIGHTS: Record<string, number> = {
  thin: 100,
  hairline: 100,
  'extra-light': 200,
  'ultra-light': 200,
  light: 300,
  normal: 400,
  regular: 400,
  book: 400,
  medium: 500,
  'semi-bold': 600,
  'demi-bold': 600,
  bold: 700,
  'extra-bold': 800,
  'ultra-bold': 800,
  black: 900,
  heavy: 900,
  'extra-black': 950,
  'ultra-black': 950,
};

function shadowCss(value: Json, at: string): string {
  const list = Array.isArray(value) ? value : [value];
  return list
    .map((s) => {
      if (!isObject(s)) throw new Error(`tokens: ${at} is not a shadow value`);
      const len = (v: Json) => {
        const d = dimension(v, at, ['px', 'rem']);
        return d.value === 0 ? '0' : `${num(d.value)}${d.unit}`;
      };
      const spread = s.spread === undefined ? 0 : dimension(s.spread, at, ['px', 'rem']).value;
      return `${s.inset === true ? 'inset ' : ''}${len(s.offsetX)} ${len(s.offsetY)} ${len(s.blur)}${spread ? ` ${len(s.spread)}` : ''} ${colorCss(s.color, at)}`;
    })
    .join(', ');
}

// css renders a token's value as a CSS custom property value.
export function css(token: Token): string {
  const at = token.path.join('.');
  const v = token.value;
  switch (token.type) {
    case 'color':
      return colorCss(v, at);
    case 'dimension': {
      const d = dimension(v, at, ['px', 'rem']);
      return `${num(d.value)}${d.unit}`;
    }
    case 'duration': {
      const d = dimension(v, at, ['ms', 's']);
      return `${num(d.value)}${d.unit}`;
    }
    case 'number': {
      if (typeof v !== 'number') throw new Error(`tokens: ${at} is not a number`);
      const unit = token.extensions.unit;
      return typeof unit === 'string' ? `${num(v)}${unit}` : num(v);
    }
    case 'fontWeight': {
      const w = typeof v === 'number' ? v : typeof v === 'string' ? WEIGHTS[v] : undefined;
      if (w === undefined) throw new Error(`tokens: ${at} is not a font weight`);
      return String(w);
    }
    case 'fontFamily':
      if (typeof v === 'string') return family(v);
      if (Array.isArray(v) && v.every((x) => typeof x === 'string')) return (v as string[]).map(family).join(', ');
      throw new Error(`tokens: ${at} is not a font family`);
    case 'cubicBezier':
      if (!Array.isArray(v) || v.length !== 4 || !v.every((x) => typeof x === 'number')) throw new Error(`tokens: ${at} is not a cubic bezier`);
      return `cubic-bezier(${(v as number[]).map(num).join(', ')})`;
    case 'shadow':
      return shadowCss(v, at);
    default:
      throw new Error(`tokens: ${at} has type ${token.type}, which rice-ui does not generate`);
  }
}

// plain renders a token for React Native and other consumers without CSS variables: px and ms lengths and
// unitless numbers become numbers, everything else stays its CSS string.
export function plain(token: Token): string | number {
  const v = token.value;
  if (token.type === 'dimension' && isObject(v) && v.unit === 'px') return v.value as number;
  if (token.type === 'duration' && isObject(v)) return v.unit === 's' ? (v.value as number) * 1000 : (v.value as number);
  if ((token.type === 'number' && typeof token.extensions.unit !== 'string') || token.type === 'fontWeight') return Number(css(token));
  return css(token);
}

// ---------- the rice model ----------

export type Kind = 'scale' | 'role' | 'density';

export type Model = {
  // Every emitted token name, in document order.
  names: string[];
  kind: Record<string, Kind>;
  // Scale names whose value depends on the theme (a theme's display font); they travel with the roles.
  themed: string[];
  themes: string[];
  densities: string[];
  defaults: Inputs;
  // Default resolution: every token, CSS value and plain value.
  root: Record<string, Token>;
  // Per theme and light or dark mode: the full resolution.
  modes: Record<string, Record<'dark' | 'light', Record<string, Token>>>;
  // Per density: the density tokens.
  density: Record<string, Record<string, Token>>;
  // The system color of each role under forced colors.
  forced: Record<string, string>;
};

const MODES = ['dark', 'light'] as const;

// model resolves every rice permutation (theme x light/dark x density) for one brand context.
export function model(resolver: ResolverDocument, read: Reader, inputs: Inputs = {}): Model {
  const defaults = modifierInputs(resolver, inputs);
  const modifier = (name: string) => {
    const m = resolver.modifiers?.[name];
    if (!m) throw new Error(`resolver: rice-ui needs a "${name}" modifier`);
    return m;
  };
  const themes = Object.keys(modifier('theme').contexts);
  const densities = Object.keys(modifier('density').contexts);
  for (const m of [...MODES, 'forced-colors']) if (!(m in modifier('mode').contexts)) throw new Error(`resolver: the mode modifier needs a "${m}" context`);

  // Which names the mode and density layers introduce: those are roles and density roles.
  const introduced = (name: string) => {
    const out = new Set<string>();
    for (const l of layers(resolver, read, defaults)) if (l.name === name) for (const p of tokenPaths(l.tree)) out.add(p.split('.').join('-'));
    return out;
  };
  const roleNames = introduced('mode');
  const densityNames = introduced('density');

  const at = (more: Inputs) => Object.fromEntries(resolve(resolver, read, { ...defaults, ...more }));
  const root = at({});
  const names = Object.keys(root);
  const kind: Record<string, Kind> = {};
  for (const n of names) kind[n] = roleNames.has(n) ? 'role' : densityNames.has(n) ? 'density' : 'scale';

  const modes: Model['modes'] = {};
  for (const theme of themes) modes[theme] = { dark: at({ theme, mode: 'dark' }), light: at({ theme, mode: 'light' }) };
  const themed = names.filter((n) => kind[n] === 'scale' && themes.some((t) => MODES.some((m) => css(modes[t][m][n]) !== css(root[n]))));

  const density: Model['density'] = {};
  for (const d of densities) {
    const all = at({ density: d });
    density[d] = Object.fromEntries(names.filter((n) => kind[n] === 'density').map((n) => [n, all[n]]));
  }

  const forced: Record<string, string> = {};
  for (const token of resolve(resolver, read, { ...defaults, mode: 'forced-colors' }).values()) {
    const system = token.extensions.system;
    if (typeof system === 'string') forced[token.name] = system;
  }
  return { names, kind, themed, themes, densities, defaults, root, modes, density, forced };
}

export const camel = (name: string) => name.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());
