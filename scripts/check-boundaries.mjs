import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const packages = ['tokens', 'core', 'web', 'native', 'editors'];
const names = Object.fromEntries(packages.map((name) => [`@moabualruz/rice-ui-${name}`, name]));
const allowed = {
  tokens: [],
  core: [],
  web: ['tokens', 'core'],
  native: ['tokens', 'core'],
  // The editors manifest declares the renderer packages; each source file is held to the role of its directory.
  editors: ['tokens', 'core', 'web', 'native'],
  'editors-headless': ['core'],
  'editors-web': ['tokens', 'core', 'web'],
  'editors-native': ['tokens', 'core', 'native'],
};
// roleOf: the rules a source file follows. Editors files under src/web render like web, under src/native like native,
// and every other editors file (headless root, contracts, tests of them) stays headless like core.
const roleOf = (name, file) => {
  if (name !== 'editors') return name;
  const path = file.split(sep).join('/');
  return path.includes('/packages/editors/src/web/') ? 'editors-web' : path.includes('/packages/editors/src/native/') ? 'editors-native' : 'editors-headless';
};
// The headless packages: no platform module, no DOM reference, no JSX.
const optionalPackages = new Set(['editors']);
const headless = new Set(['tokens', 'core', 'editors-headless']);
// The one shared Rice library a package may use that is not a rice-ui package: the editors run on the rice-flow canonical model.
const sharedLibraries = { editors: ['@moabualruz/rice-flow-model'] };
const foreign = (name, specifier) => isProduct(specifier) && !(sharedLibraries[name.split('-')[0]] ?? []).includes(bareName(specifier));
const sourceExtension = /\.(?:[cm]?[jt]sx?)$/;
const headlessGlobals = new Set([
  'AbortController',
  'AbortSignal',
  'Blob',
  'BodyInit',
  'BufferSource',
  'Crypto',
  'CryptoKey',
  'DOMException',
  'Event',
  'EventListener',
  'EventListenerOrEventListenerObject',
  'FormData',
  'Headers',
  'HeadersInit',
  'ReadableStream',
  'ReadableStreamDefaultReader',
  'ReadableStreamReadResult',
  'ReadableStreamReadDoneResult',
  'ReadableStreamReadValueResult',
  'Request',
  'RequestCache',
  'RequestCredentials',
  'RequestInit',
  'RequestMode',
  'Response',
  'ResponseInit',
  'SubtleCrypto',
  'TextDecoder',
  'TextEncoder',
  'URL',
  'URLSearchParams',
  'WritableStream',
  'atob',
  'btoa',
  'clearInterval',
  'clearTimeout',
  'console',
  'crypto',
  'fetch',
  'queueMicrotask',
  'setInterval',
  'setTimeout',
  'structuredClone',
]);
const isInside = (directory, file) => {
  const path = relative(directory, file);
  return path === '' || (!isAbsolute(path) && path !== '..' && !path.startsWith(`..${sep}`));
};
const bareName = (specifier) => (specifier.startsWith('@') ? specifier.split('/').slice(0, 2).join('/') : specifier.split('/')[0]);
const isProduct = (specifier) => /^(?:@moabualruz\/|@rice\/|@curaos\/|curaos(?:-|\/)|rice-(?!ui(?:-|\/|$)))/i.test(specifier) && !names[bareName(specifier)];
const platformModule = (specifier) =>
  /^(?:react-dom|react-native(?:-[^/]+)?|expo(?:-[^/]+)?|@expo\/[^/]+|@tauri-apps\/[^/]+|@stylexjs\/[^/]+|@types\/(?:react-dom|react-native|jsdom)|jsdom|happy-dom)(?:\/|$)/.test(
    specifier,
  );
const aliasTarget = (version) => (typeof version === 'string' && version.startsWith('npm:') ? version.slice(4).replace(/@[^@/]+$/, '') : undefined);
const auxiliary = (file) => {
  const path = file.slice(file.lastIndexOf(`${sep}packages${sep}`) + `${sep}packages${sep}`.length);
  return /(?:^|[/\\])(?:test|tests|__tests__)(?:[/\\]|$)|\.(?:test|spec|stories)\.[^.]+$/.test(path) || path === `web${sep}src${sep}config${sep}fixtures.ts`;
};
const forbiddenPlatform = (name, specifier) => platformModule(specifier) && !(name === 'tokens' && bareName(specifier) === '@stylexjs/stylex');
const json = (file) => JSON.parse(readFileSync(file, 'utf8'));
function resolvedPackage(file) {
  for (let directory = dirname(file); dirname(directory) !== directory; directory = dirname(directory)) {
    const manifest = join(directory, 'package.json');
    if (existsSync(manifest)) return { directory, pkg: json(manifest) };
  }
  return undefined;
}
const resolvedIdentity = (file) => resolvedPackage(file)?.pkg.name;

function compilerConfig(directory, filename, report) {
  const config = join(directory, filename);
  if (!existsSync(config)) return undefined;
  const loaded = ts.readConfigFile(config, ts.sys.readFile);
  if (loaded.error) report(config, undefined, 'config', ts.flattenDiagnosticMessageText(loaded.error.messageText, ' '));
  const parsed = ts.parseJsonConfigFileContent(loaded.config ?? {}, ts.sys, directory, undefined, config);
  for (const error of parsed.errors.filter((item) => item.code !== 18003)) report(config, undefined, 'config', ts.flattenDiagnosticMessageText(error.messageText, ' '));
  return parsed;
}
function compilerOptions(directory, report) {
  const parsed = compilerConfig(directory, 'tsconfig.json', report);
  return {
    ...(parsed?.options ?? { moduleResolution: ts.ModuleResolutionKind.Bundler, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }),
    allowJs: true,
    noEmit: true,
  };
}
function exportStrings(value) {
  if (typeof value === 'string') return [value];
  return value && typeof value === 'object' ? Object.values(value).flatMap(exportStrings) : [];
}
function exportEntries(value) {
  if (value && typeof value === 'object' && Object.keys(value).some((key) => key.startsWith('.'))) return Object.entries(value);
  return [['.', value]];
}
function patternCapture(pattern, value) {
  const star = pattern.indexOf('*');
  if (star < 0) return pattern === value ? '' : undefined;
  const prefix = pattern.slice(0, star);
  const suffix = pattern.slice(star + 1);
  return value.startsWith(prefix) && value.endsWith(suffix) && value.length >= prefix.length + suffix.length ? value.slice(prefix.length, value.length - suffix.length) : undefined;
}
function exportTargets(exports, subpath) {
  const entries = exportEntries(exports);
  const selected =
    entries.find(([key]) => key === subpath) ??
    entries.filter(([key]) => key.includes('*') && patternCapture(key, subpath) !== undefined).sort(([a], [b]) => b.indexOf('*') - a.indexOf('*') || b.length - a.length)[0];
  if (!selected) return [];
  const capture = patternCapture(selected[0], subpath);
  return exportStrings(selected[1])
    .filter((target) => target.startsWith('./'))
    .map((target) => target.replaceAll('*', capture));
}
function matchesPublicTarget(owner, subpath, destination) {
  return exportTargets(owner.pkg.exports, subpath).some((target) => {
    const path = resolve(owner.directory, target);
    const declarations = path.replace(/\.(mjs|cjs|js)$/, (_extension, kind) => (kind === 'mjs' ? '.d.mts' : kind === 'cjs' ? '.d.cts' : '.d.ts'));
    return destination === path || destination === declarations;
  });
}
function publicSources(directory, files, exports, report) {
  const build = compilerConfig(directory, 'tsconfig.build.json', report);
  const patterns = exportStrings(exports)
    .filter((target) => target.startsWith('./'))
    .map((target) => resolve(directory, target).split(sep).join('/'));
  return new Set(
    files.filter((file) => {
      const outputs = build ? ts.getOutputFileNames({ ...build, fileNames: files }, file, !ts.sys.useCaseSensitiveFileNames) : [];
      return [file, ...outputs].some((path) => patterns.some((pattern) => patternCapture(pattern, path.split(sep).join('/')) !== undefined));
    }),
  );
}

// Core allows Fetch/Web Crypto/streams in Node and injected structural adapters, not a DOM runtime.
// Existing origin defaults are the only ambient location seam; accepting Location itself would hide DOM coupling.
function originDefault(node) {
  const access = node.parent;
  return (
    ts.isPropertyAccessExpression(access) &&
    access.name === node &&
    ts.isIdentifier(access.expression) &&
    access.expression.text === 'globalThis' &&
    ts.isPropertyAccessExpression(access.parent) &&
    access.parent.expression === access &&
    access.parent.name.text === 'origin'
  );
}

const domSymbol = (symbol) => symbol?.declarations?.some((item) => /[/\\]lib\.dom(?:\.iterable)?\.d\.ts$/.test(item.getSourceFile().fileName)) ?? false;
function headlessType(type) {
  if (type.isUnion()) return type.types.every((part) => (part.flags & (ts.TypeFlags.Null | ts.TypeFlags.Undefined)) !== 0 || headlessType(part));
  return (
    headlessGlobals.has(type.getSymbol()?.getName()) ||
    headlessGlobals.has(type.aliasSymbol?.getName()) ||
    type.getConstructSignatures().some((signature) => headlessType(signature.getReturnType()))
  );
}
function domProperty(name, receiver, checker) {
  if (!name || headlessGlobals.has(name)) return false;
  const type = checker.getTypeAtLocation(receiver);
  return !headlessType(type) && domSymbol(type.getProperty(name)) ? name : false;
}
function domReference(node, checker) {
  if (ts.isPropertyAccessExpression(node)) {
    if (node.name.text === 'location' && originDefault(node.name)) return false;
    if (node.name.text === 'origin' && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'location' && originDefault(node.expression.name))
      return false;
    return domProperty(node.name.text, node.expression, checker);
  }
  if (ts.isElementAccessExpression(node) && ts.isStringLiteralLike(node.argumentExpression)) return domProperty(node.argumentExpression.text, node.expression, checker);
  if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent) && !node.dotDotDotToken) {
    const name = node.propertyName ?? node.name;
    if (ts.isIdentifier(name) || ts.isStringLiteralLike(name)) return domProperty(name.text, node.parent, checker);
  }
  if (!ts.isIdentifier(node)) return false;
  const parent = node.parent;
  if (ts.isPropertyAccessExpression(parent) && parent.name === node) return false;
  if ((ts.isPropertyAssignment(parent) || ts.isPropertySignature(parent) || ts.isMethodDeclaration(parent)) && parent.name === node) return false;
  return !headlessGlobals.has(node.text) && domSymbol(checker.getSymbolAtLocation(node)) ? node.text : false;
}

export function checkBoundaries(repository = root) {
  repository = realpathSync(repository);
  const failures = [];
  const report = (file, node, rule, message) => {
    const line = node ? node.getSourceFile().getLineAndCharacterOfPosition(node.getStart()).line + 1 : 1;
    failures.push({ file: relative(repository, file).split(sep).join('/'), line, rule, message });
  };
  const metadata = new Map();
  for (const name of packages) {
    const directory = join(repository, 'packages', name);
    const manifest = join(directory, 'package.json');
    // The four foundation packages are required; the editors package is checked when the tree has it.
    if (optionalPackages.has(name) && !existsSync(manifest)) continue;
    const pkg = json(manifest);
    if (pkg.name !== `@moabualruz/rice-ui-${name}`) report(manifest, undefined, 'package-name', 'unexpected package identity');
    const options = compilerOptions(directory, report);
    const dependencies = new Set();
    for (const section of ['dependencies', 'peerDependencies', 'optionalDependencies', 'devDependencies']) {
      for (const [dependency, version] of Object.entries(pkg[section] ?? {})) {
        dependencies.add(dependency);
        const alias = aliasTarget(version);
        if (foreign(name, dependency) || (alias && foreign(name, alias))) report(manifest, undefined, 'product', `${section}: product or generated API dependency ${dependency}`);
        const target = names[alias ?? dependency];
        if (target && !allowed[name].includes(target)) report(manifest, undefined, 'package-edge', `${section}: ${name} cannot depend on ${target}`);
        if (typeof version === 'string' && /^(?:file:|link:|workspace:)/.test(version))
          report(manifest, undefined, 'source-link', `${section}: ${dependency} must not link checkout source`);
        if (section !== 'devDependencies' && headless.has(name) && forbiddenPlatform(name, alias ?? dependency))
          report(manifest, undefined, 'platform', `${section}: ${name} cannot depend on ${dependency}`);
      }
    }
    const files = [];
    const walk = (directory) => {
      for (const entry of readdirSync(directory).sort()) {
        const file = join(directory, entry);
        const stat = lstatSync(file);
        if (stat.isSymbolicLink()) report(file, undefined, 'source-link', 'source symlinks cannot bypass the package boundary');
        else if (stat.isDirectory()) walk(file);
        else if (stat.isFile() && sourceExtension.test(entry)) files.push(file);
      }
    };
    if (lstatSync(directory).isSymbolicLink() || lstatSync(join(directory, 'src')).isSymbolicLink())
      report(directory, undefined, 'source-link', 'package/source roots must not be symlinked');
    else walk(join(directory, 'src'));
    metadata.set(name, { directory, options, dependencies, files, exports: pkg.exports, publicFiles: publicSources(directory, files, pkg.exports, report) });
  }
  const publicFiles = new Set([...metadata.values()].flatMap((item) => [...item.publicFiles]));
  const testOnly = (file) => auxiliary(file) && !publicFiles.has(file);
  const core = metadata.get('core');
  // One checker for every package whose sources get the DOM reference check.
  const program = ts.createProgram(
    [...core.files, ...(metadata.get('editors')?.files ?? [])].filter((file) => !testOnly(file)),
    { ...core.options, lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'] },
  );
  const checker = program.getTypeChecker();

  for (const [name, { directory, options, dependencies, files }] of metadata) {
    for (const file of files) {
      const role = roleOf(name, file);
      const source = program.getSourceFile(file) ?? ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
      for (const error of source.parseDiagnostics)
        report(
          file,
          error.start === undefined ? undefined : { getSourceFile: () => source, getStart: () => error.start },
          'syntax',
          ts.flattenDiagnosticMessageText(error.messageText, ' '),
        );
      const edge = (specifier, node) => {
        if (foreign(role, specifier)) return report(file, node, 'product', `product or generated API import ${specifier}`);
        if (specifier.startsWith('node:')) return;
        if (/^(?:https?:|data:|file:)/.test(specifier)) return report(file, node, 'source-link', `nonpackage import ${specifier}`);
        if (headless.has(role) && !testOnly(file) && forbiddenPlatform(role, specifier)) return report(file, node, 'platform', `${role} cannot import ${specifier}`);
        const resolved = ts.resolveModuleName(specifier, file, options, ts.sys).resolvedModule;
        const target = names[bareName(specifier)];
        if (target) {
          const subpath = specifier === bareName(specifier) ? '.' : `.${specifier.slice(bareName(specifier).length)}`;
          const exportMap = metadata.get(target).exports;
          const keys = exportMap && typeof exportMap === 'object' ? Object.keys(exportMap).filter((key) => key.startsWith('.')) : [];
          if (
            subpath.split('/').some((part, index) => index > 0 && (part === '.' || part === '..')) ||
            (keys.length > 0 && !keys.some((key) => key === subpath || (key.includes('*') && subpath.startsWith(key.split('*')[0]) && subpath.endsWith(key.split('*')[1]))))
          )
            return report(file, node, 'source-link', `unpublished or traversing Rice UI subpath: ${specifier}`);
          if (resolved) {
            const destination = realpathSync(resolved.resolvedFileName);
            const owner = resolvedPackage(destination);
            if (owner?.pkg.name !== bareName(specifier)) return report(file, node, 'product', `published package alias resolves to another owner: ${specifier}`);
            if (!matchesPublicTarget(owner, subpath, destination))
              return report(file, node, 'source-link', `published package alias resolves outside its public export: ${specifier}`);
          }
          // An editors renderer names its shared contract through the package's own contracts subpath, the specifier the manifest drift guard requires,
          // and takes the headless helpers from the package root, so the web bundle keeps them external instead of inlining a copy.
          if (name === 'editors' && target === 'editors' && (subpath === './contracts' || subpath === '.') && role !== 'editors-headless') return;
          if (!allowed[role].includes(target)) return report(file, node, 'package-edge', `${role} cannot import ${target}`);
          if (!dependencies.has(bareName(specifier))) report(file, node, 'undeclared', `undeclared package import ${specifier}`);
          return;
        }
        const direct = specifier.startsWith('.') ? resolve(dirname(file), specifier) : undefined;
        const resolvedFile = resolved?.resolvedFileName ?? (direct && existsSync(direct) && lstatSync(direct).isFile() ? direct : undefined);
        if (resolvedFile) {
          const destination = realpathSync(resolvedFile);
          if (name === 'editors' && isInside(directory, destination) && !destination.split(sep).includes('node_modules')) {
            const target = roleOf(name, destination);
            if (target !== role && target !== 'editors-headless') return report(file, node, 'package-edge', `${role} cannot import ${target} source`);
          }
          if (destination.split(sep).includes('node_modules')) {
            const identity = resolvedIdentity(destination);
            if (identity && foreign(role, identity)) report(file, node, 'product', `resolved product or generated API dependency: ${specifier}`);
            if (identity && names[identity]) report(file, node, 'source-link', `Rice UI dependencies must use their published name: ${specifier}`);
            if (headless.has(role) && !testOnly(file) && identity && forbiddenPlatform(role, identity)) report(file, node, 'platform', `${role} cannot import ${identity}`);
            if ((!resolved || specifier.startsWith('.')) && !testOnly(file))
              report(file, node, 'source-link', `production source must use a declared package import: ${specifier}`);
            if (!specifier.startsWith('.') && !isAbsolute(specifier) && !dependencies.has(bareName(specifier)))
              report(file, node, 'undeclared', `undeclared or alias package import ${specifier}`);
            return;
          }
          const targetPackage = packages.find((candidate) => metadata.has(candidate) && isInside(metadata.get(candidate).directory, destination));
          if (targetPackage && targetPackage !== name) {
            if (testOnly(file) && targetPackage === 'core' && destination.endsWith('.json') && isInside(join(core.directory, 'test', 'fixtures'), destination)) return;
            return report(file, node, 'source-link', `cross-package source import ${specifier}; use an allowed published package`);
          }
          if (!isInside(directory, destination) && !destination.split(sep).includes('node_modules')) return report(file, node, 'product', `checkout escape ${specifier}`);
          if (isInside(directory, destination)) {
            if (!testOnly(file) && testOnly(destination)) report(file, node, 'source-link', `production source imports test/story-only code: ${specifier}`);
            if (!isInside(join(directory, 'src'), destination) && !testOnly(file)) report(file, node, 'source-link', `production source imports outside src: ${specifier}`);
            return;
          }
        }
        if (specifier.startsWith('.') || isAbsolute(specifier) || specifier.startsWith('#'))
          return report(file, node, 'unresolved', `unresolved local or alias import ${specifier}`);
        if (!dependencies.has(bareName(specifier))) report(file, node, 'undeclared', `undeclared or unresolved alias import ${specifier}`);
      };
      for (const reference of [...source.referencedFiles, ...source.typeReferenceDirectives]) edge(reference.fileName, source);
      if (headless.has(role) && !testOnly(file)) {
        for (const reference of source.libReferenceDirectives) if (/^dom(?:\.|$)/.test(reference.fileName)) report(file, source, 'dom', 'DOM lib reference in headless source');
      }
      const visit = (node) => {
        if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) && node.moduleSpecifier) edge(node.moduleSpecifier.text, node.moduleSpecifier);
        else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference) && node.moduleReference.expression)
          edge(node.moduleReference.expression.text, node.moduleReference.expression);
        else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteralLike(node.argument.literal))
          edge(node.argument.literal.text, node.argument.literal);
        else if (ts.isCallExpression(node) && (node.expression.kind === ts.SyntaxKind.ImportKeyword || (ts.isIdentifier(node.expression) && node.expression.text === 'require'))) {
          const argument = node.arguments[0];
          if (argument && ts.isStringLiteralLike(argument)) edge(argument.text, argument);
          else if (
            testOnly(file) &&
            argument &&
            ts.isTemplateExpression(argument) &&
            argument.templateSpans.length === 1 &&
            argument.templateSpans[0].literal.text === '.json' &&
            isInside(join(directory, 'test', 'fixtures'), resolve(dirname(file), argument.head.text))
          ) {
            // Test-only JSON fixture enumeration has no runtime dependency edge. Production cannot import these loaders.
          } else report(file, node, 'computed-import', 'computed import/require cannot be checked; use a literal package specifier');
        }
        if ((role === 'core' || role === 'editors-headless') && !testOnly(file)) {
          const reference = domReference(node, checker);
          if (reference) report(file, node, 'dom', `DOM-only reference ${reference} in headless ${name}`);
        }
        if (headless.has(role) && !testOnly(file) && (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)))
          report(file, node, 'platform', 'headless source cannot render JSX');
        ts.forEachChild(node, visit);
      };
      visit(source);
    }
  }
  return failures;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length > 3) throw new Error('usage: node scripts/check-boundaries.mjs [repository-root]');
    const failures = checkBoundaries(process.argv[2] ?? root);
    for (const failure of failures) console.error(`${failure.file}:${failure.line} [${failure.rule}] ${failure.message}`);
    if (failures.length) process.exitCode = 1;
    else console.log('Package boundaries verified (source AST, resolved paths, manifests and headless core DOM references)');
  } catch (error) {
    console.error(error.code ? `boundary check failed: ${error.code}` : error.message);
    process.exitCode = 1;
  }
}
