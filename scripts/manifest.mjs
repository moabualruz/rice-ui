#!/usr/bin/env node
// The component platform-availability manifest (ticket 09).
//
//   node scripts/manifest.mjs gen     write packages/web/src/manifest/components.json
//   node scripts/manifest.mjs check   validate everything below and fail on drift (CI)
//
// Source of truth: one package-neutral file per component in manifest/components/ (manifest/component.schema.json),
// expanded into one entry per package and validated against packages/web/manifest/components.schema.json (JSON Schema
// 2020-12); legacy per-package files under packages/web/manifest/components/ are read during the transition. `check` fails when
//   - a neutral file is not named after its component, or one component is split across the two layouts;
//   - an entry does not match the schema, or two entries claim the same symbol;
//   - an exported value symbol of packages/web/src/index.ts, packages/native/src/index.ts or the editors web and native
//     indexes (packages/editors/src/web/index.ts, src/native/index.ts) has no entry, or
//     an entry names a symbol that is not exported (read with the TypeScript compiler API);
//   - a story, test or evidence path does not exist, or a component has no test; a web component lacks a
//     story file or storyConventions (the seven cases default, disabled, loading, empty, error, longText and
//     dense, each an exported story of the entry or a stated n/a), or a named story is not exported;
//   - a base library is not installed at the declared version, or its installed license differs from the
//     declared one or is outside the allow-list (MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC, OFL-1.1;
//     MPL-2.0 only for a dev-scope library such as axe-core);
//   - platform claims contradict the package (a web entry must be available on web and tauri and not on
//     native, a native entry the reverse) or a counterpart does not resolve or carries another name;
//   - the shared contract rules of docs/STANDARD.md fail (see contractProblems below);
//   - the committed components.json is not what the generator produces.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import Ajv2020 from 'ajv/dist/2020.js';
import ts from 'typescript';

export const ALLOWED_LICENSES = ['MIT', 'Apache-2.0', 'BSD-2-Clause', 'BSD-3-Clause', 'ISC', 'OFL-1.1'];
export const DEV_ONLY_LICENSES = ['MPL-2.0'];

// The component-bearing packages: each one's index, the source prefix its renderers live under, its side (web or
// native) and where its shared contracts come from. The editors package carries a web and a native renderer subpath
// with their own contracts subpath, so an entry names the subpath as its package.
const PACKAGES = {
  '@moabualruz/rice-ui-web': { index: 'packages/web/src/index.ts', source: 'packages/web/src/', side: 'web', contracts: 'core' },
  '@moabualruz/rice-ui-native': { index: 'packages/native/src/index.ts', source: 'packages/native/src/', side: 'native', contracts: 'core' },
  '@moabualruz/rice-ui-editors/web': { index: 'packages/editors/src/web/index.ts', source: 'packages/editors/src/web/', side: 'web', contracts: 'editors' },
  '@moabualruz/rice-ui-editors/native': { index: 'packages/editors/src/native/index.ts', source: 'packages/editors/src/native/', side: 'native', contracts: 'editors' },
};
export const sideOf = (pkg) => PACKAGES[pkg]?.side ?? 'native';
const SCHEMA_PATH = 'packages/web/manifest/components.schema.json';
export const COMPONENT_SCHEMA_PATH = 'manifest/component.schema.json';
// Entries live in one package-neutral file per component under manifest/components/<Name>.json (docs/STANDARD.md):
// { name, contract?: { file, props }, implementations: { "<package>": { ...that package entry } } }. The legacy layout,
// one file per package under packages/web/manifest/components/<web|native>.<Name>.json, is read too while the component
// lanes still add entries there; a component may not be split across both layouts. Every reader works on the expanded
// per-package entries, so components.json keeps one entry per package.
export const COMPONENTS_DIR = 'manifest/components';
export const LEGACY_DIR = 'packages/web/manifest/components';
const ENTRIES_DIR = COMPONENTS_DIR;
export const OUTPUT_PATH = 'packages/web/src/manifest/components.json';

const readJson = (file) => JSON.parse(readFileSync(file, 'utf8'));

// expandComponent turns one package-neutral file into its per-package entries; the shared contract goes back onto each
// entry with that package's implementation file, so the per-entry checks are unchanged.
export function expandComponent(file, component) {
  const { name, contract, implementations = {} } = component;
  return Object.entries(implementations).map(([pkg, own]) => {
    const { implementation, ...rest } = own;
    const entry = { name, package: pkg, ...rest };
    if (contract || implementation) entry.contract = { ...contract, ...(implementation ? { implementation } : {}) };
    return { file, entry };
  });
}

// collapseEntries is the inverse: per-package entries of one name into one package-neutral component.
export function collapseEntries(entries) {
  const [first] = entries;
  const component = { name: first.name };
  const shared = first.contract && { file: first.contract.file, props: first.contract.props };
  if (shared) component.contract = shared;
  component.implementations = {};
  for (const entry of entries) {
    const { name, package: pkg, contract, ...rest } = entry;
    component.implementations[pkg] = contract?.implementation ? { ...rest, implementation: contract.implementation } : rest;
  }
  return component;
}

const jsonFiles = (dir) =>
  existsSync(dir)
    ? readdirSync(dir)
        .filter((f) => f.endsWith('.json'))
        .sort()
    : [];

export function loadEntries(root) {
  const neutral = jsonFiles(join(root, COMPONENTS_DIR)).flatMap((f) => expandComponent(`${COMPONENTS_DIR}/${f}`, readJson(join(root, COMPONENTS_DIR, f))));
  const legacy = jsonFiles(join(root, LEGACY_DIR)).map((f) => ({ file: `${LEGACY_DIR}/${f}`, entry: readJson(join(root, LEGACY_DIR, f)) }));
  return [...neutral, ...legacy];
}

// layoutProblems: a neutral file must be named after its component and hold at least one package, its packages must
// differ from each other, and a component may not keep one package in each layout.
export function layoutProblems(entries) {
  const problems = [];
  const where = new Map();
  for (const { file, entry } of entries) {
    const layout = file.startsWith(`${COMPONENTS_DIR}/`) ? 'neutral' : 'legacy';
    if (layout === 'neutral' && file !== `${COMPONENTS_DIR}/${entry.name}.json`) problems.push(`${file}: the file must be named ${entry.name}.json`);
    const seen = where.get(entry.name) ?? new Set();
    seen.add(layout);
    where.set(entry.name, seen);
  }
  for (const [name, layouts] of where)
    if (layouts.size > 1) problems.push(`${COMPONENTS_DIR}/${name}.json: ${name} has entries in both layouts; move the legacy ${LEGACY_DIR} files into it`);
  return problems;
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
const WORKSPACES = ['packages/core', 'packages/web', 'packages/native', 'packages/tokens', 'packages/editors'];

function installedPackage(root, name) {
  for (const base of [...WORKSPACES, '.']) {
    const file = join(root, base, 'node_modules', name, 'package.json');
    if (existsSync(file)) return readJson(file);
  }
  return undefined;
}

// The shared contract drift guard (docs/STANDARD.md). A component offered by both packages has one name and one props
// type: both entries declare the same `contract` (a core file and its props type), and each renderer file imports that
// type from @moabualruz/rice-ui-core/contracts and annotates its exported component's props with it, so tsc rejects a
// renderer that adds, drops or retypes a prop. Components not converted yet are listed in contract-baseline.json, which
// may only shrink: a listed name that gained a contract or is no longer offered by both packages fails.
export const CONTRACT_BASELINE_PATH = 'packages/web/manifest/contract-baseline.json';
export const CONTRACTS_ENTRY = 'packages/core/src/contractsEntry.ts';
export const CONTRACTS_SPECIFIER = '@moabualruz/rice-ui-core/contracts';
const CONTRACT_SOURCES = {
  core: { entry: CONTRACTS_ENTRY, specifier: CONTRACTS_SPECIFIER },
  // Inside its own package a renderer reaches the contracts subpath by its relative path, which is the same module.
  editors: { entry: 'packages/editors/src/contracts/index.ts', specifier: '@moabualruz/rice-ui-editors/contracts', relative: 'packages/editors/src/contracts/index.ts' },
};

const exported = (node) => node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
const parse = (file) => ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.ES2022, true, file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);

// exportedNames lists every name a module exports, type or value, read syntactically.
export function exportedNames(file) {
  const names = [];
  for (const node of parse(file).statements) {
    if (ts.isExportDeclaration(node) && node.exportClause && ts.isNamedExports(node.exportClause)) {
      for (const element of node.exportClause.elements) names.push(element.name.text);
    } else if (ts.isVariableStatement(node) && exported(node)) {
      for (const declaration of node.declarationList.declarations) if (ts.isIdentifier(declaration.name)) names.push(declaration.name.text);
    } else if (
      (ts.isTypeAliasDeclaration(node) || ts.isInterfaceDeclaration(node) || ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node)) &&
      node.name &&
      exported(node)
    ) {
      names.push(node.name.text);
    }
  }
  return names.sort();
}

// sameModule: a relative specifier written with the .js extension TypeScript resolves to the .ts source.
const sameModule = (file, specifier, target) => specifier.startsWith('.') && resolve(dirname(file), specifier.replace(/\.js$/, '.ts')).endsWith(target.split('/').join(sep));

// rendererProblems checks one renderer file: it imports the props type from the contracts subpath, and the exported
// component `name` (a function declaration or an exported const arrow or function) annotates its first parameter with it.
export function rendererProblems(file, name, props, specifier = CONTRACTS_SPECIFIER, relative) {
  const source = parse(file);
  const problems = [];
  const imported = source.statements.some(
    (node) =>
      ts.isImportDeclaration(node) &&
      ts.isStringLiteral(node.moduleSpecifier) &&
      (node.moduleSpecifier.text === specifier || (relative !== undefined && sameModule(file, node.moduleSpecifier.text, relative))) &&
      node.importClause?.namedBindings &&
      ts.isNamedImports(node.importClause.namedBindings) &&
      node.importClause.namedBindings.elements.some((element) => element.name.text === props && !element.propertyName),
  );
  if (!imported) problems.push(`does not import ${props} from ${specifier}`);
  let parameters;
  for (const node of source.statements) {
    if (ts.isFunctionDeclaration(node) && exported(node) && node.name?.text === name) parameters = node.parameters;
    if (ts.isVariableStatement(node) && exported(node))
      for (const declaration of node.declarationList.declarations) {
        const init = declaration.initializer;
        if (ts.isIdentifier(declaration.name) && declaration.name.text === name && init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init)))
          parameters = init.parameters;
      }
  }
  if (!parameters) problems.push(`does not export a function component ${name}`);
  else {
    const type = parameters[0]?.type;
    if (!type || !ts.isTypeReferenceNode(type) || !ts.isIdentifier(type.typeName) || type.typeName.text !== props)
      problems.push(`${name} must take exactly ${props} as its props type, with no platform additions`);
  }
  return problems;
}

export function contractProblems(root, entries, baseline) {
  const problems = [];
  const fail = (file, message) => problems.push(`${file}: ${message}`);
  const byName = new Map();
  for (const item of entries) {
    const side = sideOf(item.entry.package);
    byName.set(item.entry.name, { ...byName.get(item.entry.name), [side]: item });
  }
  const paired = [...byName].filter(([, sides]) => sides.web && sides.native);
  const pending = new Set(baseline);
  if (pending.size !== baseline.length) fail(CONTRACT_BASELINE_PATH, 'lists a name twice');
  if (baseline.join('\n') !== [...baseline].sort().join('\n')) fail(CONTRACT_BASELINE_PATH, 'pending names must be sorted');

  for (const [name, { web, native }] of paired) {
    const [a, b] = [web.entry.contract, native.entry.contract];
    if (!a && !b) {
      if (!pending.has(name)) fail(web.file, `${name} is offered by both packages, so both entries declare a shared contract (docs/STANDARD.md); the baseline may not grow`);
    } else if (!a || !b) fail((a ? native : web).file, `${name} is offered by both packages; declare the same contract on both entries`);
    else if (a.file !== b.file || a.props !== b.props) fail(native.file, `${name} contract differs between packages (${a.file}#${a.props} on web, ${b.file}#${b.props} on native)`);
  }
  for (const name of pending) {
    const sides = byName.get(name);
    if (!sides?.web || !sides?.native) fail(CONTRACT_BASELINE_PATH, `${name} is not offered by both packages; remove it from the baseline`);
    else if (sides.web.entry.contract || sides.native.entry.contract) fail(CONTRACT_BASELINE_PATH, `${name} has a contract now; remove it from the baseline`);
  }

  for (const { file, entry } of entries) {
    const contract = entry.contract;
    if (!contract) continue;
    if (!existsSync(join(root, contract.file))) fail(file, `contract file does not exist: ${contract.file}`);
    else if (!exportedNames(join(root, contract.file)).includes(contract.props)) fail(file, `${contract.file} does not export ${contract.props}`);
    const owner = PACKAGES[entry.package];
    const source = CONTRACT_SOURCES[owner?.contracts ?? 'core'];
    const entryNames = existsSync(join(root, source.entry)) ? exportedNames(join(root, source.entry)) : [];
    if (!entryNames.includes(contract.props)) fail(file, `${contract.props} is not exported through ${source.specifier} (${source.entry})`);
    if (!owner || !contract.implementation.startsWith(owner.source)) fail(file, `contract implementation ${contract.implementation} is outside ${entry.package}`);
    else if (!existsSync(join(root, contract.implementation))) fail(file, `contract implementation does not exist: ${contract.implementation}`);
    else
      for (const problem of rendererProblems(join(root, contract.implementation), entry.name, contract.props, source.specifier, source.relative))
        fail(contract.implementation, problem);
  }
  return problems;
}

/**
 * checkManifest returns the list of problems (empty when the manifest is sound). exports maps a package
 * name to its exported value symbols, entries replaces the files on disk and lookup replaces the installed
 * package.json reader; all three exist so tests can seed a fault without touching the repository.
 */
export function checkManifest(root, { exports = {}, committed, entries: given, lookup = (name) => installedPackage(root, name), stories = storyExports, baseline } = {}) {
  const problems = [];
  const fail = (file, message) => problems.push(`${file}: ${message}`);
  const ajv = new Ajv2020({ allErrors: true, strict: true });
  const schema = readJson(join(root, SCHEMA_PATH));
  const validate = ajv.compile(schema);
  const entries = given ?? loadEntries(root);

  if (!given) {
    const validateComponent = ajv.compile(readJson(join(root, COMPONENT_SCHEMA_PATH)));
    for (const f of jsonFiles(join(root, COMPONENTS_DIR))) {
      if (!validateComponent(readJson(join(root, COMPONENTS_DIR, f))))
        for (const error of validateComponent.errors ?? []) fail(`${COMPONENTS_DIR}/${f}`, `schema: ${error.instancePath || '/'} ${error.message}`);
    }
  }
  problems.push(...layoutProblems(entries));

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

  for (const [pkg, { index }] of Object.entries(PACKAGES)) {
    // The editors subpaths are optional in a tree that does not carry the editors package (the test fixtures).
    if (!exports[pkg] && !existsSync(join(root, index))) continue;
    const exported = exports[pkg] ?? exportedValues(join(root, index));
    const covered = new Set(entries.filter((e) => e.entry.package === pkg).flatMap((e) => e.entry.symbols));
    for (const name of exported) if (!covered.has(name)) fail(index, `exported symbol ${name} has no manifest entry (add one under ${ENTRIES_DIR})`);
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
    if (entry.kind === 'component' && sideOf(entry.package) === 'web') {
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

    const own = sideOf(entry.package) === 'web' ? ['web', 'tauri'] : ['native'];
    const other = sideOf(entry.package) === 'web' ? ['native'] : ['web', 'tauri'];
    for (const platform of own) if (entry.platforms[platform].status !== 'available') fail(file, `${platform} must be available for an entry of ${entry.package}`);
    for (const platform of other) if (entry.platforms[platform].status === 'available') fail(file, `${platform} cannot be available for an entry of ${entry.package}`);
    for (const [platform, a] of Object.entries(entry.platforms)) {
      if (a.counterpart && !byKey.has(a.counterpart)) fail(file, `${platform} counterpart ${a.counterpart} is not in the manifest`);
      if (a.status === 'available' && a.counterpart) fail(file, `${platform} is available, so it needs no counterpart`);
      if (a.counterpart && a.counterpart.split(':')[1] !== entry.name)
        fail(
          file,
          `${platform} counterpart ${a.counterpart} has another name; one public name per component (docs/STANDARD.md): rename one side, or mark ${platform} unavailable and name the alternative in its reason`,
        );
    }

    for (const lib of entry.base) {
      const installed = lookup(lib.name);
      if (!installed) {
        fail(file, `base library ${lib.name} is not installed (run npm ci)`);
        continue;
      }
      if (installed.version !== lib.version) fail(file, `base library ${lib.name} is ${installed.version} when installed, the manifest says ${lib.version}`);
      const license = licenseOf(installed);
      if (license !== lib.license) fail(file, `base library ${lib.name} declares license ${license}, the manifest says ${lib.license}`);
      const allowed = ALLOWED_LICENSES.includes(license) || (lib.scope === 'dev' && DEV_ONLY_LICENSES.includes(license));
      if (!allowed)
        fail(file, `base library ${lib.name} has license ${license}, outside the allow-list (${ALLOWED_LICENSES.join(', ')}; ${DEV_ONLY_LICENSES.join(', ')} for dev-scope only)`);
    }
  }

  problems.push(...contractProblems(root, entries, baseline ?? readJson(join(root, CONTRACT_BASELINE_PATH)).pending));

  const expected = render(buildManifest(entries));
  const actual = committed ?? (existsSync(join(root, OUTPUT_PATH)) ? readFileSync(join(root, OUTPUT_PATH), 'utf8') : undefined);
  if (actual === undefined) fail(OUTPUT_PATH, 'missing; run `node scripts/manifest.mjs gen`');
  else if (actual !== expected) fail(OUTPUT_PATH, 'is not what the generator produces; run `node scripts/manifest.mjs gen` and commit it');
  return problems;
}

const licenseOf = (installed) => (typeof installed.license === 'string' ? installed.license : (installed.license?.type ?? 'UNKNOWN'));

// installedVersions writes the installed version of every base library into the text of one component file. A library
// that is missing or whose license changed keeps its old line, so the check still asks a person.
export function installedVersions(text, lookup) {
  return text.replace(/("name": ("[^"]+"),\s*"version": )"[^"]+"(,\s*"license": ("[^"]+"))/g, (whole, start, name, end, license) => {
    const installed = lookup(JSON.parse(name));
    return installed && licenseOf(installed) === JSON.parse(license) ? `${start}"${installed.version}"${end}` : whole;
  });
}

function main(argv) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const command = argv[0];
  if (command === 'versions') {
    for (const dir of [COMPONENTS_DIR, LEGACY_DIR])
      for (const name of jsonFiles(join(root, dir))) {
        const file = join(root, dir, name);
        const text = readFileSync(file, 'utf8');
        const next = installedVersions(text, (lib) => installedPackage(root, lib));
        if (next !== text) writeFileSync(file, next);
      }
  }
  if (command === 'gen' || command === 'versions') {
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
  console.error('usage: node scripts/manifest.mjs gen|versions|check');
  return 2;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exitCode = main(process.argv.slice(2));
