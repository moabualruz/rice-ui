import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const names = new Set(['tauri-shell', 'expo-app']);
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const safePath = (path) =>
  typeof path === 'string' && path.length > 0 && !isAbsolute(path) && !path.includes('\\') && path.split('/').every((part) => part && part !== '.' && part !== '..');

function snapshot(directory, prefix = '') {
  const files = {};
  for (const name of readdirSync(directory).sort()) {
    const path = join(directory, name);
    const key = prefix ? `${prefix}/${name}` : name;
    const stat = lstatSync(path);
    if (stat.isDirectory()) Object.assign(files, snapshot(path, key));
    else if (stat.isFile()) files[key] = { bytes: readFileSync(path), mode: stat.mode & 0o777 };
    else throw new Error(`template contains a nonregular entry: ${key}`);
  }
  return files;
}

export function vendorTemplate(name, target, repository = root) {
  if (!names.has(name)) throw new Error('unknown template');
  const source = realpathSync(join(repository, 'templates', name));
  const destination = resolve(target);
  const parent = realpathSync(dirname(destination));
  if (parent !== dirname(destination)) throw new Error('target parent must be a canonical path');
  const rel = relative(source, destination);
  if (rel === '' || (!rel.startsWith(`..${sep}`) && rel !== '..' && !isAbsolute(rel))) throw new Error('target must be outside the source template');
  if (existsSync(destination)) throw new Error('target must not exist; existing files are never overwritten');
  const files = snapshot(source);
  if ('rice-ui-template.lock' in files || !files['package.json']) throw new Error('invalid template source');
  const pkg = JSON.parse(files['package.json'].bytes.toString('utf8'));
  const versions = Object.entries(pkg.dependencies ?? {})
    .filter(([key]) => key.startsWith('@moabualruz/rice-ui-'))
    .map(([, version]) => version);
  const version = versions[0];
  if (!version || !/^\d+\.\d+\.\d+$/.test(version) || versions.some((item) => item !== version)) throw new Error('template requires exact lockstep Rice UI versions');
  const lock = {
    formatVersion: 1,
    template: name,
    tag: `rice-ui-v${version}`,
    version,
    files: Object.fromEntries(Object.entries(files).map(([path, file]) => [path, hash(file.bytes)])),
  };
  mkdirSync(destination);
  try {
    for (const [path, file] of Object.entries(files)) {
      const output = join(destination, path);
      mkdirSync(dirname(output), { recursive: true });
      writeFileSync(output, file.bytes, { mode: file.mode, flag: 'wx' });
    }
    writeFileSync(join(destination, 'rice-ui-template.lock'), `${JSON.stringify(lock, null, 2)}\n`, { flag: 'wx' });
  } catch (error) {
    rmSync(destination, { recursive: true, force: true });
    throw error;
  }
  return lock;
}

export function verifyTemplate(target) {
  const directory = realpathSync(target);
  const lockPath = join(directory, 'rice-ui-template.lock');
  if (!lstatSync(lockPath).isFile()) throw new Error('template lock must be a regular file');
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  if (
    lock.formatVersion !== 1 ||
    !names.has(lock.template) ||
    !/^\d+\.\d+\.\d+$/.test(lock.version) ||
    lock.tag !== `rice-ui-v${lock.version}` ||
    !lock.files ||
    typeof lock.files !== 'object' ||
    Array.isArray(lock.files) ||
    !Object.keys(lock.files).length
  )
    throw new Error('invalid template lock');
  for (const [path, digest] of Object.entries(lock.files)) {
    if (!safePath(path) || !/^[a-f0-9]{64}$/.test(digest)) throw new Error('invalid template lock entry');
    let current = directory;
    for (const part of path.split('/')) {
      current = join(current, part);
      if (lstatSync(current).isSymbolicLink()) throw new Error(`template drift: ${path}`);
    }
    if (!lstatSync(current).isFile() || hash(readFileSync(current)) !== digest) throw new Error(`template drift: ${path}`);
  }
  return lock;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.length !== 2) throw new Error('usage: vendor-template.sh <tauri-shell|expo-app|verify> <target-dir>');
    const lock = args[0] === 'verify' ? verifyTemplate(args[1]) : vendorTemplate(args[0], args[1]);
    console.log(`${lock.template}: ${args[0] === 'verify' ? 'verified' : 'vendored'} ${lock.tag}, ${Object.keys(lock.files).length} files`);
  } catch (error) {
    console.error(error.code ? `template operation failed: ${error.code}` : error.message);
    process.exitCode = 1;
  }
}
