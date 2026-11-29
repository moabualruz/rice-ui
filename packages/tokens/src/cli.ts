#!/usr/bin/env node
// rice-tokens: the product side of the token pipeline. No network access; every input is a local file.
//
//   rice-tokens brand <overlay.tokens.json> --name <brand> [--out <dir>] [--only css,stylex,values] [--strict]
//       Writes <brand>.brand.css, <brand>.brand.stylex.ts and <brand>.brand.values.ts (or the --only subset) and
//       prints the contrast pairs the brand misses (--strict exits 1 when any pair misses).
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

const design = fileURLToPath(new URL('../design/', import.meta.url));
const readJson = (file: string): Json => JSON.parse(readFileSync(file, 'utf8'));
const writeJson = (file: string, data: unknown) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
};

export function main(argv: string[], log: (line: string) => void = console.log): number {
  const [command, input, ...rest] = argv;
  const flag = (name: string) => {
    const i = rest.indexOf(`--${name}`);
    return i >= 0 ? rest[i + 1] : undefined;
  };
  if (!command || !input || command === '--help') {
    log('usage: rice-tokens brand <overlay.tokens.json> --name <brand> [--out <dir>] [--only css,stylex,values] [--strict]');
    log('       rice-tokens figma <variables.json> --out <overlay.tokens.json> [--map <mapping.json>]');
    log('       rice-tokens tokens-studio <tokens.json> --out <dir>');
    return command ? 0 : 2;
  }
  if (command === 'brand') {
    const name = flag('name');
    if (!name) throw new Error('rice-tokens brand: --name is required');
    const out = resolvePath(flag('out') ?? '.');
    const resolver = readJson(join(design, 'rice.resolver.json')) as unknown as ResolverDocument;
    const build = buildBrand(
      resolver,
      (ref) => readJson(join(design, ref)),
      name,
      readJson(input) as JsonObject,
      readJson(join(design, 'contrast.json')) as unknown as ContrastFile,
    );
    const outputs = { css: [`${name}.brand.css`, build.css], stylex: [`${name}.brand.stylex.ts`, build.stylexTs], values: [`${name}.brand.values.ts`, build.valuesTs] } as const;
    const only = (flag('only') ?? 'css,stylex,values').split(',') as (keyof typeof outputs)[];
    for (const kind of only) if (!(kind in outputs)) throw new Error(`rice-tokens brand: --only takes css, stylex and values, not ${kind}`);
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
