#!/usr/bin/env node
// rice-tokens: the product side of the token pipeline. No network access; every input is a local file.
//
//   rice-tokens brand <overlay.tokens.json> --name <brand> [--out <dir>] [--only css,stylex,values] [--strict]
//       Writes <brand>.brand.css, <brand>.brand.stylex.ts and <brand>.brand.values.ts (or the --only subset) and
//       prints the contrast pairs the brand misses (--strict exits 1 when any pair misses).
//   rice-tokens static <skin> [--out <dir>]
//       Writes <skin>.static.css, a standalone sheet for a site without a framework (see static-skins.ts).
//   rice-tokens figma <variables.json> --out <overlay.tokens.json> [--map <mapping.json>]
//       Converts a saved Figma GET variables/local response into a DTCG overlay (see import.ts for the mapping).
//   rice-tokens tokens-studio <tokens.json> --out <dir>
//       Converts a Tokens Studio file into DTCG set files plus tokens.resolver.json.
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildBrand } from './brand.ts';
import type { ContrastFile } from './contrast.ts';
import type { Json, JsonObject, ResolverDocument } from './dtcg.ts';
import { type FigmaMapping, type FigmaVariablesResponse, fromFigmaVariables, fromTokensStudio, slug } from './import.ts';
import { staticCss } from './static-css.ts';
import type { StaticSkin } from './static-skins.ts';

const skins = ['aurora', 'docs-aqua', 'atlas', 'graphite'] as const satisfies readonly StaticSkin[];

const design = fileURLToPath(new URL('../design/', import.meta.url));
const readJson = (file: string): Json => JSON.parse(readFileSync(file, 'utf8'));
const writeJson = (file: string, data: unknown) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
};

export function main(argv: string[], log: (line: string) => void = console.log): number {
  const [command, input, ...rest] = argv;
  const flag = (name: string) => {
    const i = rest.lastIndexOf(`--${name}`);
    if (i < 0) return undefined;
    const value = rest[i + 1];
    if (!value || value.startsWith('--')) throw new Error(`rice-tokens: --${name} needs a value`);
    return value;
  };
  if (!command || !input || command === '--help') {
    log('usage: rice-tokens brand <overlay.tokens.json> --name <brand> [--out <dir>] [--only css,stylex,values] [--strict]');
    log('       rice-tokens preset <brand> [--out <dir>] [--only css,stylex,values]');
    log(`       rice-tokens static <${skins.join('|')}> [--out <dir>]`);
    log('       rice-tokens figma <variables.json> --out <overlay.tokens.json> [--map <mapping.json>]');
    log('       rice-tokens tokens-studio <tokens.json> --out <dir>');
    return command === '--help' ? 0 : 2;
  }
  if (command === 'static') {
    const skin = skins.find((key) => key === input);
    if (!skin) throw new Error(`rice-tokens static: expected one of ${skins.join(', ')}`);
    const dir = flag('out');
    if (rest.length && (rest.length !== 2 || !dir?.trim())) {
      throw new Error('rice-tokens static: only --out <dir> is supported');
    }
    const css = staticCss(skin);
    const out = resolvePath(dir ?? '.');
    const file = `${skin}.static.css`;
    mkdirSync(out, { recursive: true });
    writeFileSync(join(out, file), css);
    log(`rice-tokens: wrote ${file} to ${out}`);
    return 0;
  }
  if (command === 'brand' || command === 'preset') {
    const preset = command === 'preset';
    if (preset && !/^[a-z][a-z0-9-]*$/.test(input)) throw new Error('rice-tokens: invalid preset name');
    if (preset && rest.includes('--name')) throw new Error('rice-tokens preset: --name cannot override a bundled brand');
    const name = preset ? input : flag('name');
    if (!name) throw new Error('rice-tokens brand: --name is required');
    const out = resolvePath(flag('out') ?? '.');
    const resolver = readJson(join(design, 'rice.resolver.json')) as unknown as ResolverDocument;
    const build = buildBrand(
      resolver,
      (ref) => readJson(join(design, ref)),
      name,
      readJson(preset ? join(design, 'brands', `${input}.tokens.json`) : input) as JsonObject,
      readJson(join(design, 'contrast.json')) as unknown as ContrastFile,
    );
    const outputs = { css: [`${name}.brand.css`, build.css], stylex: [`${name}.brand.stylex.ts`, build.stylexTs], values: [`${name}.brand.values.ts`, build.valuesTs] } as const;
    const only = (flag('only') ?? 'css,stylex,values').split(',') as (keyof typeof outputs)[];
    for (const kind of only) if (!Object.hasOwn(outputs, kind)) throw new Error(`rice-tokens ${command}: --only takes css, stylex and values, not ${kind}`);
    if (preset && build.contrast.length) {
      for (const miss of build.contrast) log(`contrast: ${miss}`);
      return 1;
    }
    mkdirSync(out, { recursive: true });
    for (const kind of only) writeFileSync(join(out, outputs[kind][0]), outputs[kind][1]);
    log(`rice-tokens: wrote ${only.map((k) => outputs[k][0]).join(', ')} to ${out}`);
    for (const miss of build.contrast) log(`contrast: ${miss}`);
    return rest.includes('--strict') && build.contrast.length ? 1 : 0;
  }
  if (command === 'figma') {
    const out = flag('out');
    if (!out) throw new Error('rice-tokens figma: --out is required');
    const map = flag('map');
    writeJson(out, fromFigmaVariables(readJson(input) as unknown as FigmaVariablesResponse, map ? (readJson(map) as unknown as FigmaMapping) : {}));
    log(`rice-tokens: wrote ${out}`);
    return 0;
  }
  if (command === 'tokens-studio') {
    const out = flag('out');
    if (!out) throw new Error('rice-tokens tokens-studio: --out is required');
    const { sets, resolver } = fromTokensStudio(readJson(input) as JsonObject);
    for (const [set, tree] of Object.entries(sets)) writeJson(join(out, `${set.split('/').map(slug).join('/')}.tokens.json`), tree);
    writeJson(join(out, 'tokens.resolver.json'), resolver);
    log(`rice-tokens: wrote ${Object.keys(sets).length} sets and tokens.resolver.json to ${out}`);
    return 0;
  }
  throw new Error(`rice-tokens: unknown command ${command}`);
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) process.exitCode = main(process.argv.slice(2));
