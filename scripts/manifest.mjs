#!/usr/bin/env node
// The component platform-availability manifest (ticket 09).
//
//   node scripts/manifest.mjs gen     write packages/web/src/manifest/components.json
//   node scripts/manifest.mjs check   validate everything below and fail on drift (CI)
//
// Source of truth: one metadata file per component in packages/web/manifest/components/, validated against
// packages/web/manifest/components.schema.json (JSON Schema 2020-12). `check` fails when
//   - an entry does not match the schema, or two entries claim the same symbol;
//   - an exported value symbol of packages/web/src/index.ts or packages/native/src/index.ts has no entry, or
//     an entry names a symbol that is not exported (read with the TypeScript compiler API);
//   - a story, test or evidence path does not exist, or a component has no test; a web component lacks a
//     story file or storyConventions (the seven cases default, disabled, loading, empty, error, longText and
//     dense, each an exported story of the entry or a stated n/a), or a named story is not exported;
//   - a base library is not installed at the declared version, or its installed license differs from the
//     declared one or is outside the allow-list (MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC, OFL-1.1;
//     MPL-2.0 only for a dev-scope library such as axe-core);
//   - platform claims contradict the package (a web entry must be available on web and tauri and not on
//     native, a native entry the reverse) or a counterpart does not resolve;
//   - the committed components.json is not what the generator produces.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import ts from 'typescript';

export const ALLOWED_LICENSES = ['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'OFL-1.1'];
export const DEV_ONLY_LICENSES = ['MPL-2.0'];

const PACKAGE_DIR = { '@moabualruz/rice-ui-web': 'packages/web', '@moabualruz/rice-ui-native': 'packages/native' };
const SCHEMA_PATH = 'packages/web/manifest/components.schema.json';
const ENTRIES_DIR = 'packages/web/manifest/components';
export const OUTPUT_PATH = 'packages/web/src/manifest/components.json';

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

export function loadEntries(root) {
  const dir = join(root, ENTRIES_DIR);
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => ({ file: `${ENTRIES_DIR}/${f}`, entry: readJson(join(dir, f)) }));
}

export function buildManifest(entries) {
  const components = entries.map((e) => e.entry).sort((a, b) => a.package.localeCompare(b.package) || a.name.localeCompare(b.name));
  return { $schema: '../../manifest/components.schema.json', schemaVersion: 1, components };
}

export const render = (manifest) => `${JSON.stringify(manifest, null, 2)}\n`;

// exportedValues lists the value (not type-only) exports of a package index. It reads the index syntactically
// (the TypeScript parser, no type resolution), so it gives the same answer before and after the packages are
// built: `export type { X }` and `export { type X }` are skipped, `export { a } from` and `export const`,
// `function` and `class` declarations are values. `export *` is refused: list exports explicitly.
export function exportedValues(indexFile) {
  const source = ts.createSourceFile(indexFile, readFileSync(indexFile, 'utf8'), ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
  const names = [];
  for (const node of source.statements) {
    if (ts.isExportDeclaration(node)) {
      if (!node.exportClause) throw new Error(`${indexFile}: \`export *\` hides exports from the manifest; list them explicitly`);
      if (node.isTypeOnly || !ts.isNamedExports(node.exportClause)) continue;
      for (const element of node.exportClause.elements) if (!element.isTypeOnly) names.push(element.name.text);
    } else if (ts.isVariableStatement(node) && node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) {
      for (const declaration of node.declarationList.declarations) if (ts.isIdentifier(declaration.name)) names.push(declaration.name.text);
    } else if (
      (ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node) || ts.isEnumDeclaration(node)) &&
      node.name &&
      node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
    ) {
      names.push(node.name.text);
    }
  }
  return names.sort();
}

// storyExports lists the names a story file exports (const, function or class declarations and named export
// lists), read syntactically like the package indexes. The default export (the CSF meta) is not a story.
export function storyExports(file) {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.ES2022, true, ts.ScriptKind.TSX);
  const names = [];
  for (const node of source.statements) {
    if (ts.isVariableStatement(node) && node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) {
      for (const declaration of node.declarationList.declarations) if (ts.isIdentifier(declaration.name)) names.push(declaration.name.text);
    } else if (ts.isExportDeclaration(node) && node.exportClause && ts.isNamedExports(node.exportClause)) {
      for (const element of node.exportClause.elements) names.push(element.name.text);
    }
  }
  return names.sort();
}

export const STORY_CASES = ['default', 'disabled', 'loading', 'empty', 'error', 'longText', 'dense'];

// A library can be installed under the workspace package that depends on it when the hoisted copy at the root is another
// version (anser: React Native's tooling needs 1.x, @moabualruz/rice-ui-core pins 2.3.5). The packages are searched first,
// so the manifest records the version the shipped package resolves, then the root.
const WORKSPACES = ['packages/core', 'packages/web', 'packages/native', 'packages/tokens'];

function installedPackage(root, name) {
  for (const base of [...WORKSPACES, '.']) {
    const file = join(root, base, 'node_modules', name, 'package.json');
    if (existsSync(file)) return readJson(file);
  }
  return undefined;
}

/**
 * checkManifest returns the list of problems (empty when the manifest is sound). exports maps a package
 * name to its exported value symbols, entries replaces the files on disk and lookup replaces the installed
 * package.json reader; all three exist so tests can seed a fault without touching the repository.
 */
export function checkManifest(root, { exports = {}, committed, entries: given, lookup = (name) => installedPackage(root, name), stories = storyExports } = {}) {
  const problems = [];
  const fail = (file, message) => problems.push(`${file}: ${message}`);
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  const schema = readJson(join(root, SCHEMA_PATH));
  const validate = ajv.compile(schema);
  const entries = given ?? loadEntries(root);

  for (const { file, entry } of entries) {
    const single = { schemaVersion: 1, components: [entry] };
    if (!validate(single)) {
      for (const error of validate.errors ?? []) fail(file, `schema: ${error.instancePath || '/'} ${error.message}`);
    }
  }
  if (problems.length > 0) return problems;

  const byKey = new Map();
  const symbolOwner = new Map();
  for (const { file, entry } of entries) {
    const key = `${entry.package}:${entry.name}`;
    if (byKey.has(key)) fail(file, `duplicate entry ${key}`);
    byKey.set(key, entry);
    for (const symbol of entry.symbols) {
      const owner = `${entry.package}:${symbol}`;
      if (symbolOwner.has(owner)) fail(file, `symbol ${symbol} is also claimed by ${symbolOwner.get(owner)}`);
      symbolOwner.set(owner, entry.name);
    }
  }

  for (const [pkg, dir] of Object.entries(PACKAGE_DIR)) {
    const exported = exports[pkg] ?? exportedValues(join(root, dir, 'src/index.ts'));
    const covered = new Set(entries.filter((e) => e.entry.package === pkg).flatMap((e) => e.entry.symbols));
    for (const name of exported) if (!covered.has(name)) fail(`${dir}/src/index.ts`, `exported symbol ${name} has no manifest entry (add one under ${ENTRIES_DIR})`);
    for (const name of covered) if (!exported.includes(name)) fail(`${pkg}`, `manifest names ${name}, which the package index does not export`);
  }

  for (const { file, entry } of entries) {
    for (const [group, paths] of [
      ['stories', entry.stories],
      ['tests', entry.tests],
      ['accessibility.evidence', entry.accessibility.evidence],
    ]) {
      for (const path of paths) if (!existsSync(join(root, path))) fail(file, `${group} path does not exist: ${path}`);
    }
    if (entry.kind === 'component' && entry.tests.length === 0) fail(file, 'a component needs at least one test');
    if (entry.kind === 'component' && entry.package === '@moabualruz/rice-ui-web') {
      if (entry.stories.length === 0) fail(file, 'a web component needs a story file');
      if (!entry.storyConventions) fail(file, 'a web component needs storyConventions (default, disabled, loading, empty, error, longText, dense)');
      else {
        const exported = new Set(entry.stories.filter((p) => existsSync(join(root, p))).flatMap((p) => stories(join(root, p))));
        for (const kase of STORY_CASES) {
          const value = entry.storyConventions[kase];
          if (typeof value === 'string' && !exported.has(value)) fail(file, `storyConventions.${kase} names story ${value}, which no listed story file exports`);
        }
        const covered = STORY_CASES.filter((kase) => typeof entry.storyConventions[kase] === 'string');
        if (!covered.includes('default')) fail(file, 'storyConventions.default must name a story, not n/a');
      }
    }
    if (entry.accessibility.screenReader === 'run') {
      // A run is claimed only with its harness script (the ticket 01 harness) and the record it wrote, both in the evidence list.
      const ev = entry.accessibility.evidence;
      const script = ev.some((p) => /^apps\/native-playground\/a11y\/[a-z-]+-scenarios\.sh$/.test(p));
      const record = ev.some((p) => p.startsWith('docs/prototype-evidence/') && !p.endsWith('.png'));
      if (!script || !record)
        fail(
          file,
          'screenReader "run" needs an evidence record from ticket 01: a scenario script under apps/native-playground/a11y and a record under docs/prototype-evidence in accessibility.evidence',
        );
    }

    const own = entry.package === '@moabualruz/rice-ui-web' ? ['web', 'tauri'] : ['native'];
    const other = entry.package === '@moabualruz/rice-ui-web' ? ['native'] : ['web', 'tauri'];
    for (const platform of own) if (entry.platforms[platform].status !== 'available') fail(file, `${platform} must be available for an entry of ${entry.package}`);
    for (const platform of other) if (entry.platforms[platform].status === 'available') fail(file, `${platform} cannot be available for an entry of ${entry.package}`);
    for (const [platform, a] of Object.entries(entry.platforms)) {
      if (a.counterpart && !byKey.has(a.counterpart)) fail(file, `${platform} counterpart ${a.counterpart} is not in the manifest`);
      if (a.status === 'available' && a.counterpart) fail(file, `${platform} is available, so it needs no counterpart`);
    }

    for (const lib of entry.base) {
      const installed = lookup(lib.name);
      if (!installed) {
        fail(file, `base library ${lib.name} is not installed (run npm ci)`);
        continue;
      }
      if (installed.version !== lib.version) fail(file, `base library ${lib.name} is ${installed.version} when installed, the manifest says ${lib.version}`);
      const license = typeof installed.license === 'string' ? installed.license : (installed.license?.type ?? 'UNKNOWN');
      if (license !== lib.license) fail(file, `base library ${lib.name} declares license ${license}, the manifest says ${lib.license}`);
      const allowed = ALLOWED_LICENSES.includes(license) || (lib.scope === 'dev' && DEV_ONLY_LICENSES.includes(license));
      if (!allowed)
        fail(file, `base library ${lib.name} has license ${license}, outside the allow-list (${ALLOWED_LICENSES.join(', ')}; ${DEV_ONLY_LICENSES.join(', ')} for dev-scope only)`);
    }
  }

  const expected = render(buildManifest(entries));
  const actual = committed ?? (existsSync(join(root, OUTPUT_PATH)) ? readFileSync(join(root, OUTPUT_PATH), 'utf8') : undefined);
  if (actual === undefined) fail(OUTPUT_PATH, 'missing; run `node scripts/manifest.mjs gen`');
  else if (actual !== expected) fail(OUTPUT_PATH, 'is not what the generator produces; run `node scripts/manifest.mjs gen` and commit it');
  return problems;
}

function main(argv) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const command = argv[0];
  if (command === 'gen') {
    const manifest = buildManifest(loadEntries(root));
    const problems = checkManifest(root, { committed: render(manifest) }).filter((p) => !p.startsWith(`${OUTPUT_PATH}:`));
    if (problems.length > 0) {
      for (const p of problems) console.error(`manifest: ${p}`);
      return 1;
    }
    writeFileSync(join(root, OUTPUT_PATH), render(manifest));
    console.log(`manifest: wrote ${OUTPUT_PATH} (${manifest.components.length} entries)`);
    return 0;
  }
  if (command === 'check') {
    const problems = checkManifest(root);
    for (const p of problems) console.error(`manifest: ${p}`);
    const entries = loadEntries(root).map((e) => e.entry);
    console.log(problems.length === 0 ? `manifest: ok (${entries.length} entries)` : `manifest: ${problems.length} problem(s)`);
    return problems.length === 0 ? 0 : 1;
  }
  console.error('usage: node scripts/manifest.mjs gen|check');
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exitCode = main(process.argv.slice(2));
