import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeLock } from './portable-lock.mjs';
import { lockstepVersion } from './versions-lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const names = ['core', 'native', 'tokens'].map((name) => `@moabualruz/rice-ui-${name}`);
const nativeNpmrc = 'replace-registry-host=npmjs\nignore-scripts=true\nstrict-peer-deps=true\nlegacy-peer-deps=false\nforce=false\n';
const digest = (bytes, algorithm = 'sha256') =>
  createHash(algorithm)
    .update(bytes)
    .digest(algorithm === 'sha512' ? 'base64' : 'hex');
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const same = (left, right) => JSON.stringify(left) === JSON.stringify(right);

function run(command, args, cwd, env = process.env) {
  const result = spawnSync(command, args, { cwd, env, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024, timeout: 300000 });
  if (result.status !== 0) {
    const code = `${result.stderr ?? ''}`.match(/\b(?:E[A-Z][A-Z0-9_]+)\b/)?.[0] ?? result.error?.code ?? result.status;
    throw new Error(`native-consumer: ${command} failed (${code})`);
  }
  return result.stdout;
}

function approvedConsumerPackage(artifacts, repository = root) {
  const expectedVersion = lockstepVersion(repository);
  const template = 'templates/expo-app/package.json';
  const bytes = readFileSync(join(repository, template));
  const pkg = JSON.parse(bytes);
  if (pkg.workspaces || pkg.dependencies?.expo !== '57.0.27' || pkg.dependencies?.react !== '19.2.3' || pkg.dependencies?.['react-native'] !== '0.86.3') {
    throw new Error('native-consumer: expected the approved standalone Expo template');
  }
  for (const field of ['dependencies', 'devDependencies', 'overrides']) {
    for (const [name, version] of Object.entries(pkg[field] ?? {})) {
      if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`native-consumer: ${name} must have an exact approved pin`);
    }
  }
  if (
    !Array.isArray(artifacts) ||
    !same(
      artifacts.map((artifact) => artifact.name),
      names,
    ) ||
    new Set(artifacts.map((artifact) => artifact.path)).size !== names.length
  ) {
    throw new Error('native-consumer: invalid approved consumer artifacts');
  }
  delete pkg.scripts;
  for (const artifact of artifacts) {
    if (artifact.version !== expectedVersion || pkg.dependencies[artifact.name] !== artifact.version || !/^artifacts\/[a-z0-9.-]+\.tgz$/.test(artifact.path)) {
      throw new Error('native-consumer: invalid approved consumer artifacts');
    }
    const spec = `file:${artifact.path}`;
    pkg.dependencies[artifact.name] = spec;
    pkg.overrides[artifact.name] = spec;
  }
  return { pkg, source: { template, templateSha256: digest(bytes) } };
}

export function nativeConsumerInputs(packDirectory, repository = root) {
  const expectedVersion = lockstepVersion(repository);
  const pack = realpathSync(packDirectory);
  const reportBytes = readFileSync(join(pack, 'pack-report.json'));
  const report = JSON.parse(reportBytes);
  const artifacts = names.map((name) => {
    const entries = report.packages.filter((entry) => entry.name === name);
    const entry = entries[0];
    if (entries.length !== 1 || entry.version !== expectedVersion || !/^[a-z0-9.-]+\.tgz$/.test(entry.filename)) {
      throw new Error(`native-consumer: missing or invalid approved ${name} artifact`);
    }
    const source = join(pack, entry.filename);
    if (!lstatSync(source).isFile() || lstatSync(source).isSymbolicLink()) throw new Error('native-consumer: artifacts must be regular files');
    const bytes = readFileSync(source);
    if (digest(bytes) !== entry.sha256 || `sha512-${digest(bytes, 'sha512')}` !== entry.integrity) throw new Error(`native-consumer: artifact checksum mismatch for ${name}`);
    const metadata = JSON.parse(run('tar', ['-xOf', source, 'package/package.json'], repository));
    if (metadata.name !== name || metadata.version !== entry.version || metadata.workspaces) throw new Error(`native-consumer: tarball identity mismatch for ${name}`);
    for (const [sibling, version] of Object.entries(metadata.dependencies ?? {})) {
      if (sibling.startsWith('@moabualruz/') && (!names.includes(sibling) || version !== expectedVersion))
        throw new Error(`native-consumer: invalid sibling dependency in ${name}`);
    }
    return { name, version: entry.version, path: `artifacts/${entry.filename}`, sha256: entry.sha256, integrity: entry.integrity };
  });
  const approved = approvedConsumerPackage(artifacts, repository);
  return { ...approved, artifacts, pack, source: { ...approved.source, packReportSha256: digest(reportBytes) } };
}

export function validateNativeLock(pkg, lock, artifacts) {
  if (pkg.workspaces || lock.lockfileVersion !== 3 || !lock.packages?.[''] || lock.packages[''].workspaces) throw new Error('native-consumer: expected a standalone npm v3 lock');
  const top = lock.packages[''];
  if (lock.name !== pkg.name || lock.version !== pkg.version || top.name !== pkg.name || top.version !== pkg.version)
    throw new Error('native-consumer: lock root identity differs from consumer');
  for (const field of ['dependencies', 'devDependencies', 'optionalDependencies']) {
    if (!same(top[field] ?? {}, pkg[field] ?? {})) throw new Error(`native-consumer: lock root ${field} differ from consumer`);
  }
  const byName = new Map(artifacts.map((artifact) => [artifact.name, artifact]));
  for (const [path, entry] of Object.entries(lock.packages)) {
    if (!path) continue;
    if (!path.startsWith('node_modules/') || path.includes('..') || path.includes('\\') || entry.link || entry.workspaces)
      throw new Error(`native-consumer: workspace contamination at ${path}`);
    const name = path.split('node_modules/').at(-1);
    const artifact = byName.get(name);
    if (name.startsWith('@moabualruz/')) {
      if (!artifact || entry.version !== artifact.version || entry.resolved !== `file:${artifact.path}` || entry.integrity !== artifact.integrity)
        throw new Error(`native-consumer: unverified private artifact at ${path}`);
    } else {
      if (typeof entry.resolved !== 'string' || !entry.resolved.startsWith('https://registry.npmjs.org/') || !/^sha(256|384|512)-[A-Za-z0-9+/]+=*$/.test(entry.integrity ?? ''))
        throw new Error(`native-consumer: noncanonical public dependency at ${path}`);
      const url = new URL(entry.resolved);
      if (url.username || url.password || url.search || url.hash || !url.pathname.endsWith('.tgz')) throw new Error(`native-consumer: invalid public tarball at ${path}`);
    }
    for (const name of ['react', 'react-native', 'expo']) {
      if (path.split('node_modules/').at(-1) === name && entry.version !== pkg.dependencies[name]) throw new Error(`native-consumer: approved ${name} pin drift`);
    }
  }
  for (const [name, version] of Object.entries({ ...pkg.dependencies, ...pkg.devDependencies })) {
    const entry = lock.packages[`node_modules/${name}`];
    if (!entry || (!byName.has(name) && entry.version !== version)) throw new Error(`native-consumer: missing exact direct dependency ${name}`);
  }
  if (normalizeLock(structuredClone(lock))) throw new Error('native-consumer: public lock URLs are not canonical');
}

function readNativeConsumer(directory) {
  const target = realpathSync(directory);
  const manifest = readJson(join(target, 'consumer-manifest.json'));
  if (manifest.formatVersion !== 1 || !same(manifest.install, { scripts: false, strictPeers: true, workspaces: false }) || manifest.artifacts?.length !== names.length)
    throw new Error('native-consumer: invalid consumer manifest');
  const approved = approvedConsumerPackage(manifest.artifacts);
  if (manifest.source?.template !== approved.source.template || manifest.source?.templateSha256 !== approved.source.templateSha256) {
    throw new Error('native-consumer: approved template provenance mismatch');
  }
  const expected = ['package.json', 'package-lock.json', '.npmrc', ...manifest.artifacts.map((artifact) => artifact.path)];
  if (!same(Object.keys(manifest.files ?? {}).sort(), [...expected].sort())) throw new Error('native-consumer: invalid consumer file set');
  for (const path of expected) {
    if (!/^(package\.json|package-lock\.json|\.npmrc|artifacts\/[a-z0-9.-]+\.tgz)$/.test(path)) throw new Error('native-consumer: invalid consumer file path');
    const file = join(target, path);
    const stat = lstatSync(file);
    if (stat.isSymbolicLink() || !stat.isFile() || (path.startsWith('artifacts/') && lstatSync(join(target, 'artifacts')).isSymbolicLink())) {
      throw new Error(`native-consumer: consumer checksum mismatch for ${path}`);
    }
    const bytes = readFileSync(file);
    const sha256 = digest(bytes);
    if (sha256 !== manifest.files[path]) throw new Error(`native-consumer: consumer checksum mismatch for ${path}`);
    const artifact = manifest.artifacts.find((entry) => entry.path === path);
    if (artifact && (artifact.sha256 !== sha256 || artifact.integrity !== `sha512-${digest(bytes, 'sha512')}`)) {
      throw new Error(`native-consumer: artifact checksum mismatch for ${artifact.name}`);
    }
  }
  if (existsSync(join(target, 'node_modules'))) throw new Error('native-consumer: consumer seed contains node_modules');
  const pkg = readJson(join(target, 'package.json'));
  const lock = readJson(join(target, 'package-lock.json'));
  if (!same(pkg, approved.pkg)) throw new Error('native-consumer: consumer package differs from approved template');
  validateNativeLock(pkg, lock, manifest.artifacts);
  return manifest;
}

export function verifyNativeConsumer(directory) {
  const manifest = readNativeConsumer(directory);
  if (readFileSync(join(directory, '.npmrc'), 'utf8') !== nativeNpmrc)
    throw new Error('native-consumer: expected portable npm configuration with registry-only replacement and environment-owned registry selection');
  return manifest;
}

export function generateNativeConsumer(packDirectory, target, seed) {
  const inputs = nativeConsumerInputs(packDirectory);
  const destination = resolve(target);
  const parent = realpathSync(dirname(destination));
  if (parent !== dirname(destination) || existsSync(destination) || relative(root, destination).split(/[\\/]/)[0] !== '..')
    throw new Error('native-consumer: target must be new, canonical and outside the UI workspace');
  let seedLock;
  if (seed) {
    const seedDirectory = realpathSync(seed);
    const manifest = readNativeConsumer(seedDirectory);
    const packageBytes = readFileSync(join(seedDirectory, 'package.json'));
    const lockBytes = readFileSync(join(seedDirectory, 'package-lock.json'));
    if (manifest.files?.['package.json'] !== digest(packageBytes) || manifest.files?.['package-lock.json'] !== digest(lockBytes) || !same(JSON.parse(packageBytes), inputs.pkg))
      throw new Error('native-consumer: seed checksum or package mismatch');
    seedLock = JSON.parse(lockBytes);
    validateNativeLock(inputs.pkg, seedLock, inputs.artifacts);
  }
  const npmVersion = run('npm', ['--version'], root).trim();
  if (!/^11\./.test(npmVersion) || !process.version.startsWith('v24.')) throw new Error('native-consumer: requires native npm 11 on Node 24');
  mkdirSync(destination);
  mkdirSync(join(destination, 'artifacts'));
  for (const artifact of inputs.artifacts) copyFileSync(join(inputs.pack, artifact.path.slice('artifacts/'.length)), join(destination, artifact.path));
  writeFileSync(join(destination, 'package.json'), json(inputs.pkg));
  writeFileSync(join(destination, '.npmrc'), nativeNpmrc);
  if (seedLock) writeFileSync(join(destination, 'package-lock.json'), json(seedLock));
  const env = { ...process.env };
  for (const key of Object.keys(env))
    if (/^npm_config_(force|legacy_peer_deps|allow_remote|ignore_scripts|strict_peer_deps|workspaces|package_lock_only)$/i.test(key)) delete env[key];
  const args = [
    'install',
    '--package-lock-only',
    '--ignore-scripts',
    '--strict-peer-deps',
    '--legacy-peer-deps=false',
    '--force=false',
    '--no-workspaces',
    '--no-audit',
    '--no-fund',
  ];
  run('npm', args, destination, env);
  const lockPath = join(destination, 'package-lock.json');
  const lock = readJson(lockPath);
  normalizeLock(lock);
  validateNativeLock(inputs.pkg, lock, inputs.artifacts);
  if (seedLock && !same(lock, seedLock)) throw new Error('native-consumer: seeded generation changed the approved lock');
  writeFileSync(lockPath, json(lock));
  if (existsSync(join(destination, 'node_modules'))) throw new Error('native-consumer: lock-only generation created node_modules');
  const files = Object.fromEntries(
    ['package.json', 'package-lock.json', '.npmrc', ...inputs.artifacts.map((artifact) => artifact.path)].map((path) => [path, digest(readFileSync(join(destination, path)))]),
  );
  const manifest = {
    formatVersion: 1,
    generator: 'scripts/native-consumer.mjs',
    generatorSha256: digest(readFileSync(fileURLToPath(import.meta.url))),
    portableLockSha256: digest(readFileSync(join(root, 'scripts/portable-lock.mjs'))),
    source: inputs.source,
    npm: npmVersion,
    node: process.version,
    install: { scripts: false, strictPeers: true, workspaces: false },
    artifacts: inputs.artifacts,
    files,
  };
  writeFileSync(join(destination, 'consumer-manifest.json'), json(manifest));
  return manifest;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.length < 2 || args.length > 3 || (args[0] === 'verify' && args.length !== 2))
      throw new Error('usage: node scripts/native-consumer.mjs <pack-dir> <new-consumer-dir> [approved-consumer-seed-dir], or verify <consumer-dir>');
    const manifest = args[0] === 'verify' ? verifyNativeConsumer(args[1]) : generateNativeConsumer(...args);
    console.log(`native-consumer: ${Object.keys(manifest.files).length} verified standalone files`);
  } catch (error) {
    console.error(error.code ? `native-consumer: ${error.code}` : error.message);
    process.exitCode = 1;
  }
}
