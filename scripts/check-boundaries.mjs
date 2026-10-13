import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const packages = ['tokens', 'core', 'web', 'native'];
const names = Object.fromEntries(packages.map((name) => [`@moabualruz/rice-ui-${name}`, name]));
const allowed = { tokens: [], core: [], web: ['tokens', 'core'], native: ['tokens', 'core'] };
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
function resolvedIdentity(file) {
  for (let directory = dirname(file); dirname(directory) !== directory; directory = dirname(directory)) {
    const manifest = join(directory, 'package.json');
    if (existsSync(manifest)) return json(manifest).name;
  }
  return undefined;
}

function compilerOptions(directory, report) {
  const config = join(directory, 'tsconfig.json');
  if (!existsSync(config)) return { moduleResolution: ts.ModuleResolutionKind.Bundler, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022, allowJs: true };
  const loaded = ts.readConfigFile(config, ts.sys.readFile);
  if (loaded.error) report(config, undefined, 'config', ts.flattenDiagnosticMessageText(loaded.error.messageText, ' '));
  const parsed = ts.parseJsonConfigFileContent(loaded.config ?? {}, ts.sys, directory);
  for (const error of parsed.errors.filter((item) => item.code !== 18003)) report(config, undefined, 'config', ts.flattenDiagnosticMessageText(error.messageText, ' '));
  return { ...parsed.options, allowJs: true, noEmit: true };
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

function domReference(node, checker) {
  if (ts.isElementAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'globalThis' && ts.isStringLiteralLike(node.argumentExpression)) {
    const name = node.argumentExpression.text;
    const declarations = checker.getTypeAtLocation(node.expression).getProperty(name)?.declarations ?? [];
    return !headlessGlobals.has(name) && declarations.length > 0 && declarations.some((item) => /[/\\]lib\.dom(?:\.iterable)?\.d\.ts$/.test(item.getSourceFile().fileName));
  }
  if (!ts.isIdentifier(node)) return false;
  const parent = node.parent;
  if (ts.isPropertyAccessExpression(parent) && parent.name === node && !(ts.isIdentifier(parent.expression) && parent.expression.text === 'globalThis')) return false;
  if ((ts.isPropertyAssignment(parent) || ts.isPropertySignature(parent) || ts.isMethodDeclaration(parent)) && parent.name === node) return false;
  if (node.text === 'location' && originDefault(node)) return false;
  const symbol = checker.getSymbolAtLocation(node);
  const declarations = symbol?.declarations ?? [];
  return !headlessGlobals.has(node.text) && declarations.length > 0 && declarations.some((item) => /[/\\]lib\.dom(?:\.iterable)?\.d\.ts$/.test(item.getSourceFile().fileName));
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
    const pkg = json(manifest);
    if (pkg.name !== `@moabualruz/rice-ui-${name}`) report(manifest, undefined, 'package-name', 'unexpected package identity');
    const options = compilerOptions(directory, report);
    const dependencies = new Set();
    for (const section of ['dependencies', 'peerDependencies', 'optionalDependencies', 'devDependencies']) {
      for (const [dependency, version] of Object.entries(pkg[section] ?? {})) {
        dependencies.add(dependency);
        const alias = aliasTarget(version);
        if (isProduct(dependency) || (alias && isProduct(alias))) report(manifest, undefined, 'product', `${section}: product or generated API dependency ${dependency}`);
        const target = names[alias ?? dependency];
        if (target && !allowed[name].includes(target)) report(manifest, undefined, 'package-edge', `${section}: ${name} cannot depend on ${target}`);
        if (typeof version === 'string' && /^(?:file:|link:|workspace:)/.test(version))
          report(manifest, undefined, 'source-link', `${section}: ${dependency} must not link checkout source`);
        if (section !== 'devDependencies' && (name === 'core' || name === 'tokens') && forbiddenPlatform(name, alias ?? dependency))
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
    metadata.set(name, { directory, options, dependencies, files, exports: pkg.exports });
  }
  const core = metadata.get('core');
  const program = ts.createProgram(
    core.files.filter((file) => !auxiliary(file)),
    { ...core.options, lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'] },
  );
  const checker = program.getTypeChecker();

  for (const [name, { directory, options, dependencies, files }] of metadata) {
    for (const file of files) {
      const source = program.getSourceFile(file) ?? ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
      for (const error of source.parseDiagnostics)
        report(
          file,
          error.start === undefined ? undefined : { getSourceFile: () => source, getStart: () => error.start },
          'syntax',
          ts.flattenDiagnosticMessageText(error.messageText, ' '),
        );
      const edge = (specifier, node) => {
        if (isProduct(specifier)) return report(file, node, 'product', `product or generated API import ${specifier}`);
        if (specifier.startsWith('node:')) return;
        if (/^(?:https?:|data:|file:)/.test(specifier)) return report(file, node, 'source-link', `nonpackage import ${specifier}`);
        if ((name === 'core' || name === 'tokens') && !auxiliary(file) && forbiddenPlatform(name, specifier))
          return report(file, node, 'platform', `${name} cannot import ${specifier}`);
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
          if (resolved && resolvedIdentity(realpathSync(resolved.resolvedFileName)) !== bareName(specifier))
            return report(file, node, 'product', `published package alias resolves to another owner: ${specifier}`);
          if (!allowed[name].includes(target)) return report(file, node, 'package-edge', `${name} cannot import ${target}`);
          if (!dependencies.has(bareName(specifier))) report(file, node, 'undeclared', `undeclared package import ${specifier}`);
          return;
        }
        const direct = specifier.startsWith('.') ? resolve(dirname(file), specifier) : undefined;
        const resolvedFile = resolved?.resolvedFileName ?? (direct && existsSync(direct) && lstatSync(direct).isFile() ? direct : undefined);
        if (resolvedFile) {
          const destination = realpathSync(resolvedFile);
          if (destination.split(sep).includes('node_modules')) {
            const identity = resolvedIdentity(destination);
            if (identity && isProduct(identity)) report(file, node, 'product', `resolved product or generated API dependency: ${specifier}`);
            if (identity && names[identity]) report(file, node, 'source-link', `Rice UI dependencies must use their published name: ${specifier}`);
            if ((name === 'core' || name === 'tokens') && !auxiliary(file) && identity && forbiddenPlatform(name, identity))
              report(file, node, 'platform', `${name} cannot import ${identity}`);
            if ((!resolved || specifier.startsWith('.')) && !auxiliary(file))
              report(file, node, 'source-link', `production source must use a declared package import: ${specifier}`);
            if (!specifier.startsWith('.') && !isAbsolute(specifier) && !dependencies.has(bareName(specifier)))
              report(file, node, 'undeclared', `undeclared or alias package import ${specifier}`);
            return;
          }
          const targetPackage = packages.find((candidate) => isInside(metadata.get(candidate).directory, destination));
          if (targetPackage && targetPackage !== name) {
            if (auxiliary(file) && targetPackage === 'core' && destination.endsWith('.json') && isInside(join(core.directory, 'test', 'fixtures'), destination)) return;
            return report(file, node, 'source-link', `cross-package source import ${specifier}; use an allowed published package`);
          }
          if (!isInside(directory, destination) && !destination.split(sep).includes('node_modules')) return report(file, node, 'product', `checkout escape ${specifier}`);
          if (isInside(directory, destination)) {
            if (!auxiliary(file) && auxiliary(destination)) report(file, node, 'source-link', `production source imports test/story-only code: ${specifier}`);
            if (!isInside(join(directory, 'src'), destination) && !auxiliary(file)) report(file, node, 'source-link', `production source imports outside src: ${specifier}`);
            return;
          }
        }
        if (specifier.startsWith('.') || isAbsolute(specifier) || specifier.startsWith('#'))
          return report(file, node, 'unresolved', `unresolved local or alias import ${specifier}`);
        if (!dependencies.has(bareName(specifier))) report(file, node, 'undeclared', `undeclared or unresolved alias import ${specifier}`);
      };
      for (const reference of [...source.referencedFiles, ...source.typeReferenceDirectives]) edge(reference.fileName, source);
      if ((name === 'core' || name === 'tokens') && !auxiliary(file)) {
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
            auxiliary(file) &&
            argument &&
            ts.isTemplateExpression(argument) &&
            argument.templateSpans.length === 1 &&
            argument.templateSpans[0].literal.text === '.json' &&
            isInside(join(directory, 'test', 'fixtures'), resolve(dirname(file), argument.head.text))
          ) {
            // Test-only JSON fixture enumeration has no runtime dependency edge. Production cannot import these loaders.
          } else report(file, node, 'computed-import', 'computed import/require cannot be checked; use a literal package specifier');
        }
        if (name === 'core' && !auxiliary(file) && domReference(node, checker))
          report(file, node, 'dom', `DOM-only reference ${ts.isElementAccessExpression(node) ? node.argumentExpression.text : node.text} in headless core`);
        if ((name === 'core' || name === 'tokens') && !auxiliary(file) && (ts.isJsxElement(node) || ts.isJsxSelfClosingElement(node) || ts.isJsxFragment(node)))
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
