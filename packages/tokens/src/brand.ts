import { type ContrastFile, measure, parsePairs } from './contrast.ts';
import { camel, type JsonObject, model, plain, type Reader, type ResolverDocument, type Source } from './dtcg.ts';
import { brandCss, brandStylex, brandValues, brandValuesTs, rolesOf } from './emit.ts';
import type { BrandValues } from './native.ts';

// A product brand overlay is one DTCG 2025.10 file (or several) that the rice resolver applies as a context of
// its `brand` modifier: after the theme palette, before mode and density. It may change any token:
//
//   scales       "font-body", "font-display", "r-action", "z": { "overlay": ... } at the root;
//   palettes     "palette": { "light": { "accent": ... }, "dark": { ... } }, which every theme's mode files read;
//   densities    "density": { "comfortable": { "control-md": ... } }, which the density files read.
//
// buildBrand resolves rice with and without the overlay and writes only the differences, for CSS (data-brand),
// for StyleX (complete createTheme objects for the web ThemeRoot) and for React Native (the native ThemeProvider
// brand prop), and measures the contrast pair list with the brand applied.

export function withBrand(resolver: ResolverDocument, name: string, sources: Source[]): ResolverDocument {
  const brand = resolver.modifiers?.brand;
  if (!brand) throw new Error('resolver: rice-ui needs a "brand" modifier');
  return { ...resolver, modifiers: { ...resolver.modifiers, brand: { ...brand, contexts: { ...brand.contexts, [name]: sources } } } };
}

export type BrandBuild = {
  values: BrandValues;
  css: string;
  stylexTs: string;
  valuesTs: string;
  // Every contrast pair that misses its minimum with the brand applied, as "theme mode: kind fg on bg is x:1, needs y:1".
  contrast: string[];
};

export function buildBrand(resolver: ResolverDocument, read: Reader, name: string, overlay: JsonObject | JsonObject[], contrast?: ContrastFile, from?: string): BrandBuild {
  if (!/^[a-z][a-z0-9-]*$/.test(name)) throw new Error(`brand: name "${name}" must be lower case letters, digits and dashes`);
  const rice = model(resolver, read);
  const branded = model(withBrand(resolver, name, Array.isArray(overlay) ? overlay : [overlay]), read, { brand: name });
  for (const n of branded.names) if (!rice.names.includes(n)) throw new Error(`brand: ${n} is not a rice token; a brand changes existing roles only`);
  for (const n of branded.themed) {
    if (!rice.themed.includes(n)) throw new Error(`brand: fixed scale ${n} cannot vary by theme or mode`);
  }
  const values = brandValues(name, rice, branded);
  const misses: string[] = [];
  if (contrast) {
    const { palette } = rolesOf(rice);
    for (const theme of rice.themes)
      for (const mode of ['dark', 'light'] as const) {
        const roles = Object.fromEntries(palette.map((n) => [camel(n), plain(branded.modes[theme][mode][n])]));
        for (const pair of parsePairs(contrast)) {
          const m = measure(pair, roles);
          if (m.ratio < m.minimum)
            misses.push(
              `${theme} ${mode}: ${pair.kind} ${pair.fg} on ${pair.bg}${pair.over === 'surface' ? '' : ` over ${pair.over}`} is ${m.ratio.toFixed(2)}:1, needs ${m.minimum}:1`,
            );
        }
      }
  }
  return { values, css: brandCss(rice, branded, name), stylexTs: brandStylex(rice, branded, name, from), valuesTs: brandValuesTs(values), contrast: misses };
}
