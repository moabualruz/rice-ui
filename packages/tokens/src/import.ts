import type { Json, JsonObject, ResolverDocument } from './dtcg.ts';

// Importers that turn design tool exports into DTCG 2025.10 token trees, so designs can drive themes:
//
//   fromFigmaVariables  the Figma REST API response of GET /v1/files/:key/variables/local (Enterprise plans,
//                       scope file_variables:read), saved to a file. The importer never calls the API.
//   fromTokensStudio    a Tokens Studio for Figma JSON file (single file sync), legacy (value, type) or
//                       DTCG ($value, $type) format, with its $themes and $metadata.
//
// Both handle a stated subset and throw on anything else, naming the variable or token, so nothing is dropped
// silently. Names are split on "/" (Figma) or follow the set's nesting (Tokens Studio); each segment is turned
// into a lower case, dash separated DTCG name.

const isObject = (v: unknown): v is JsonObject => typeof v === 'object' && v !== null && !Array.isArray(v);

export const slug = (segment: string) =>
  segment
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

function setPath(tree: JsonObject, path: string[], token: JsonObject, at: string) {
  let node = tree;
  for (const part of path.slice(0, -1)) {
    const next = node[part];
    if (next !== undefined && (!isObject(next) || '$value' in next)) throw new Error(`import: ${at} nests under the token ${part}`);
    node[part] ??= {};
    node = node[part] as JsonObject;
  }
  const last = path.at(-1) as string;
  if (last in node) throw new Error(`import: two tokens map to ${path.join('.')} (${at})`);
  node[last] = token;
}

const hex2 = (v: number) =>
  Math.round(Math.min(1, Math.max(0, v)) * 255)
    .toString(16)
    .padStart(2, '0');

const srgb = (r: number, g: number, b: number, a = 1): JsonObject => ({
  colorSpace: 'srgb',
  components: [r, g, b].map((x) => Number(x.toFixed(4))),
  ...(a < 1 ? { alpha: Number(a.toFixed(4)) } : {}),
  hex: `#${hex2(r)}${hex2(g)}${hex2(b)}`,
});

// ---------- Figma Variables ----------

type FigmaColor = { r: number; g: number; b: number; a?: number };
type FigmaAlias = { type: 'VARIABLE_ALIAS'; id: string };
type FigmaVariable = {
  id: string;
  name: string;
  variableCollectionId: string;
  resolvedType: 'BOOLEAN' | 'FLOAT' | 'STRING' | 'COLOR';
  valuesByMode: Record<string, boolean | number | string | FigmaColor | FigmaAlias>;
  description?: string;
  scopes?: string[];
};
type FigmaCollection = { id: string; name: string; modes: { modeId: string; name: string }[]; defaultModeId: string };
export type FigmaVariablesResponse = { meta: { variables: Record<string, FigmaVariable>; variableCollections: Record<string, FigmaCollection> } };

const DIMENSION_SCOPES = new Set(['CORNER_RADIUS', 'WIDTH_HEIGHT', 'GAP', 'STROKE_FLOAT', 'FONT_SIZE', 'LETTER_SPACING', 'EFFECT_FLOAT', 'PARAGRAPH_SPACING', 'PARAGRAPH_INDENT']);

// FigmaMapping says where each collection lands in the overlay tree.
//   modes    { "Color": { "Light": ["palette", "light"] } } puts the Light mode's variables under palette.light.
//   sources  collections (often "Primitives") whose variables are values for aliases only: they land under their
//            slugged collection name in a group marked as a rice source group, so they are never emitted.
// Any other collection contributes its default mode at the root.
export type FigmaMapping = { modes?: Record<string, Record<string, string[]>>; sources?: string[] };

export function fromFigmaVariables(response: FigmaVariablesResponse, options: FigmaMapping = {}): JsonObject {
  const meta = response?.meta;
  if (!isObject(meta) || !isObject(meta.variables) || !isObject(meta.variableCollections))
    throw new Error('figma: not a GET variables/local response (meta.variables, meta.variableCollections)');
  const variables = meta.variables as unknown as Record<string, FigmaVariable>;
  const collections = meta.variableCollections as unknown as Record<string, FigmaCollection>;
  const pathOf = (v: FigmaVariable) => v.name.split('/').map(slug);
  const tree: JsonObject = {};
  const sources = new Set(options.sources ?? []);
  const mapping: Record<string, Record<string, string[]>> = { ...options.modes };
  for (const c of Object.values(collections)) {
    if (!sources.has(c.name) || mapping[c.name]) continue;
    const def = c.modes.find((m) => m.modeId === c.defaultModeId)?.name ?? '';
    mapping[c.name] = { [def]: [slug(c.name)] };
    tree[slug(c.name)] = { $description: `Figma collection ${c.name}: values for aliases.`, $extensions: { 'dev.rice-ui': { source: true } } };
  }
  for (const name of [...Object.keys(mapping), ...sources])
    if (!Object.values(collections).some((c) => c.name === name)) throw new Error(`figma: the mapping names collection "${name}", which the export does not have`);

  for (const variable of Object.values(variables)) {
    const collection = collections[variable.variableCollectionId];
    if (!collection) throw new Error(`figma: variable ${variable.name} names an unknown collection`);
    const placement = mapping[collection.name] ?? { [collection.modes.find((m) => m.modeId === collection.defaultModeId)?.name ?? '']: [] };
    for (const [modeName, prefix] of Object.entries(placement)) {
      const mode = collection.modes.find((m) => m.name === modeName);
      if (!mode) throw new Error(`figma: collection "${collection.name}" has no mode "${modeName}"`);
      const raw = variable.valuesByMode[mode.modeId];
      const at = `${collection.name}/${modeName}/${variable.name}`;
      if (raw === undefined) throw new Error(`figma: ${at} has no value`);
      const token: JsonObject = {};
      const scopes = new Set(variable.scopes ?? []);
      if (isObject(raw) && (raw as { type?: string }).type === 'VARIABLE_ALIAS') {
        const target = variables[(raw as FigmaAlias).id];
        if (!target) throw new Error(`figma: ${at} aliases a variable that is not in the export (a remote library variable?)`);
        const targetCollection = collections[target.variableCollectionId];
        const targetPlacement = mapping[targetCollection?.name ?? ''];
        const targetPrefix = targetPlacement?.[modeName] ?? (targetPlacement ? Object.values(targetPlacement)[0] : []);
        token.$value = `{${[...targetPrefix, ...pathOf(target)].join('.')}}`;
      } else if (variable.resolvedType === 'COLOR') {
        const c = raw as FigmaColor;
        if (!isObject(c) || typeof c.r !== 'number') throw new Error(`figma: ${at} is not an RGBA color`);
        token.$type = 'color';
        token.$value = srgb(c.r, c.g, c.b, c.a ?? 1);
      } else if (variable.resolvedType === 'FLOAT') {
        if (typeof raw !== 'number') throw new Error(`figma: ${at} is not a number`);
        if (scopes.has('FONT_WEIGHT')) Object.assign(token, { $type: 'fontWeight', $value: raw });
        else if ([...scopes].some((s) => DIMENSION_SCOPES.has(s))) Object.assign(token, { $type: 'dimension', $value: { value: raw, unit: 'px' } });
        else Object.assign(token, { $type: 'number', $value: raw });
      } else if (variable.resolvedType === 'STRING' && scopes.has('FONT_FAMILY')) {
        if (typeof raw !== 'string') throw new Error(`figma: ${at} is not a string`);
        Object.assign(token, { $type: 'fontFamily', $value: raw });
      } else {
        throw new Error(
          `figma: ${at} is a ${variable.resolvedType} variable${variable.resolvedType === 'STRING' ? ' without the FONT_FAMILY scope' : ''}; rice-ui imports colors, numbers and font families`,
        );
      }
      if (variable.description) token.$description = variable.description;
      token.$extensions = { 'com.figma': { variableId: variable.id, collection: collection.name, mode: modeName } };
      setPath(tree, [...prefix, ...pathOf(variable)], token, at);
    }
  }
  return tree;
}

// ---------- Tokens Studio ----------

const ALIAS = /^\{[^{}]+\}$/;

function tsColor(value: string, at: string): Json {
  if (ALIAS.test(value)) return value;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value.trim());
  if (hex) {
    const h = hex[1].length === 3 ? [...hex[1]].map((c) => c + c).join('') : hex[1];
    const ch = (i: number) => Number.parseInt(h.slice(i, i + 2), 16) / 255;
    return srgb(ch(0), ch(2), ch(4), h.length === 8 ? ch(6) : 1);
  }
  const rgb = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)\s*(?:,\s*([\d.]+%?)\s*)?\)$/i.exec(value.trim());
  if (rgb) {
    const alpha = rgb[4] === undefined ? 1 : rgb[4].endsWith('%') ? Number.parseFloat(rgb[4]) / 100 : Number(rgb[4]);
    return srgb(Number(rgb[1]) / 255, Number(rgb[2]) / 255, Number(rgb[3]) / 255, alpha);
  }
  throw new Error(`tokens studio: ${at} color ${value} is not hex or rgb(a)`);
}

function tsDimension(value: Json, at: string): Json {
  if (typeof value === 'string' && ALIAS.test(value)) return value;
  if (typeof value === 'number') return { value, unit: 'px' };
  const m = typeof value === 'string' ? /^(-?[\d.]+)(px|rem)?$/.exec(value.trim()) : null;
  if (!m) throw new Error(`tokens studio: ${at} dimension ${JSON.stringify(value)} is not px, rem or a number`);
  return { value: Number(m[1]), unit: m[2] ?? 'px' };
}

const tsNumber = (value: Json, at: string): Json => {
  if (typeof value === 'number' || (typeof value === 'string' && ALIAS.test(value))) return value;
  const m = typeof value === 'string' ? /^(-?[\d.]+)(%)?$/.exec(value.trim()) : null;
  if (!m) throw new Error(`tokens studio: ${at} ${JSON.stringify(value)} is not a number`);
  return m[2] ? Number(m[1]) / 100 : Number(m[1]);
};

const NAMED_WEIGHTS: Record<string, number> = {
  thin: 100,
  extralight: 200,
  light: 300,
  regular: 400,
  normal: 400,
  medium: 500,
  semibold: 600,
  bold: 700,
  extrabold: 800,
  black: 900,
};

function tsToken(node: JsonObject, at: string): JsonObject {
  const dtcg = '$value' in node;
  const type = (dtcg ? node.$type : node.type) as string | undefined;
  const value = (dtcg ? node.$value : node.value) as Json;
  const description = (dtcg ? node.$description : node.description) as string | undefined;
  const out: JsonObject = {};
  if (typeof value === 'string' && /\{[^{}]+\}/.test(value) && !ALIAS.test(value))
    throw new Error(`tokens studio: ${at} uses math or a partial reference (${value}); resolve it in Tokens Studio first`);
  switch (type) {
    case 'color':
      Object.assign(out, { $type: 'color', $value: typeof value === 'string' ? tsColor(value, at) : value });
      break;
    case 'dimension':
    case 'spacing':
    case 'sizing':
    case 'borderRadius':
    case 'borderWidth':
    case 'fontSizes':
    case 'paragraphSpacing':
      Object.assign(out, { $type: 'dimension', $value: tsDimension(value, at) });
      break;
    case 'fontFamilies':
    case 'fontFamily':
      Object.assign(out, {
        $type: 'fontFamily',
        $value: typeof value === 'string' && !ALIAS.test(value) ? value.split(',').map((s) => s.trim().replace(/^["']|["']$/g, '')) : value,
      });
      break;
    case 'fontWeights':
    case 'fontWeight': {
      const named = typeof value === 'string' ? NAMED_WEIGHTS[value.toLowerCase().replace(/[\s-]/g, '')] : undefined;
      Object.assign(out, { $type: 'fontWeight', $value: named ?? tsNumber(value, at) });
      break;
    }
    case 'lineHeights':
    case 'opacity':
    case 'number':
      Object.assign(out, { $type: 'number', $value: tsNumber(value, at) });
      break;
    case 'duration':
      Object.assign(out, { $type: 'duration', $value: typeof value === 'number' ? { value, unit: 'ms' } : value });
      break;
    case 'boxShadow':
    case 'shadow': {
      const list = Array.isArray(value) ? value : [value];
      Object.assign(out, {
        $type: 'shadow',
        $value: list.map((s, i) => {
          if (!isObject(s)) throw new Error(`tokens studio: ${at} shadow ${i} is not an object`);
          return {
            color: typeof s.color === 'string' ? tsColor(s.color, at) : s.color,
            offsetX: tsDimension(s.x ?? s.offsetX ?? 0, at),
            offsetY: tsDimension(s.y ?? s.offsetY ?? 0, at),
            blur: tsDimension(s.blur ?? 0, at),
            spread: tsDimension(s.spread ?? 0, at),
            ...(s.type === 'innerShadow' || s.inset === true ? { inset: true } : {}),
          };
        }),
      });
      break;
    }
    default:
      throw new Error(`tokens studio: ${at} has type ${type ?? '(none)'}; rice-ui imports color, dimension, font, number, duration and shadow tokens`);
  }
  if (description) out.$description = description;
  return out;
}

function tsTree(node: JsonObject, path: string[]): JsonObject {
  const out: JsonObject = {};
  for (const [key, value] of Object.entries(node)) {
    if (key.startsWith('$')) continue;
    if (!isObject(value)) throw new Error(`tokens studio: ${[...path, key].join('.')} is neither a group nor a token`);
    const isLeaf = '$value' in value || ('value' in value && 'type' in value);
    out[slug(key)] = isLeaf ? tsToken(value, [...path, key].join('.')) : tsTree(value, [...path, key]);
  }
  return out;
}

type TokensStudioTheme = { name: string; group?: string; selectedTokenSets: Record<string, 'enabled' | 'source' | 'disabled'> };

// fromTokensStudio converts every token set to a DTCG tree and the themes to a resolver document: sets marked
// "source" by any theme form the base set, each theme group becomes a modifier and each theme a context made of
// its enabled sets. The resolver names set files as `<set>.tokens.json` (set name slugged, "/" kept as folders).
export function fromTokensStudio(file: JsonObject): { sets: Record<string, JsonObject>; resolver: ResolverDocument } {
  if (!isObject(file)) throw new Error('tokens studio: not a JSON object');
  const metadata = isObject(file.$metadata) ? file.$metadata : {};
  const order = Array.isArray(metadata.tokenSetOrder) ? (metadata.tokenSetOrder as string[]) : Object.keys(file).filter((k) => !k.startsWith('$'));
  const sets: Record<string, JsonObject> = {};
  for (const name of order) {
    const set = file[name];
    if (!isObject(set)) throw new Error(`tokens studio: set ${name} is missing`);
    sets[name] = tsTree(set, [name]);
  }
  const fileOf = (set: string) => ({ $ref: `${set.split('/').map(slug).join('/')}.tokens.json` });
  const themes = (Array.isArray(file.$themes) ? file.$themes : []) as unknown as TokensStudioTheme[];
  if (!themes.length) return { sets, resolver: { version: '2025.10', sets: { tokens: { sources: order.map(fileOf) } }, resolutionOrder: [{ $ref: '#/sets/tokens' }] } };

  const source = order.filter((s) => themes.some((t) => t.selectedTokenSets?.[s] === 'source'));
  const modifiers: NonNullable<ResolverDocument['modifiers']> = {};
  for (const theme of themes) {
    const group = slug(theme.group ?? 'theme');
    modifiers[group] ??= { contexts: {} };
    const contexts = modifiers[group].contexts;
    contexts[slug(theme.name)] = order.filter((s) => theme.selectedTokenSets?.[s] === 'enabled').map(fileOf);
  }
  for (const m of Object.values(modifiers)) m.default = Object.keys(m.contexts)[0];
  return {
    sets,
    resolver: {
      version: '2025.10',
      sets: source.length ? { base: { sources: source.map(fileOf) } } : {},
      modifiers,
      resolutionOrder: [...(source.length ? [{ $ref: '#/sets/base' }] : []), ...Object.keys(modifiers).map((m) => ({ $ref: `#/modifiers/${m}` }))],
    },
  };
}
