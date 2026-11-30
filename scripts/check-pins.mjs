#!/usr/bin/env node
// Pin policy guard (UIF-3). React, react-dom and react-native are pinned exactly and follow the installed
// Expo SDK, never npm `latest`. This fails when:
//   1. a root `overrides` entry for react, react-dom or react-native is not an exact version;
//   2. more than one copy of any of the three resolves (lockfile or `npm ls`); the message names the
//      package that pulled the extra copy;
//   3. a resolved version differs from the pin set derived from the installed Expo SDK
//      (expo/bundledNativeModules.json) or violates the react-native package's own react peer range;
//   4. a workspace package's react, react-dom or react-native peer range is unconstrained or excludes the
//      pinned version;
//   5. an SDK-bound pin (FlashList, react-native-svg, the community slider and date picker) differs from the SDK data, in the lockfile or in an
//      exact workspace dependency.
// Node only, no dependencies. `node scripts/check-pins.mjs [--root <dir>]` checks a checkout; the exported
// checkPins() is the pure core that scripts/check-pins.test.mjs exercises with fixture lockfiles.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REACT_PACKAGES = ['react', 'react-dom', 'react-native'];
export const SDK_BOUND = ['@shopify/flash-list', 'react-native-svg', '@react-native-community/slider', '@react-native-community/datetimepicker'];

const EXACT = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

function parse(version) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?$/.exec(version);
  return m ? { n: [Number(m[1]), Number(m[2]), Number(m[3])], pre: m[4] } : undefined;
}

function compare(a, b) {
  for (let i = 0; i < 3; i++) if (a.n[i] !== b.n[i]) return a.n[i] < b.n[i] ? -1 : 1;
  if (a.pre === b.pre) return 0;
  if (a.pre === undefined) return 1;
  if (b.pre === undefined) return -1;
  return a.pre < b.pre ? -1 : 1;
}

// satisfies implements the range forms the pinned packages use: exact, ^, ~, >=, >, <=, <, x-ranges,
// "*", hyphens, space separated AND and "||" OR. Unknown forms return false unless the caller
// requests a distinct sentinel, so exclusion policies can refuse an unverified range.
export function satisfies(version, range, { unknown = false } = {}) {
  const v = parse(version);
  if (!v) return false;
  if (typeof range !== 'string') return unknown;
  const normalized = range.replace(/(\S+)\s+-\s+(\S+)/g, '>=$1 <=$2').replace(/(\^|~|>=|<=|>|<|=)\s+(?=\S)/g, '$1');
  const alternatives = normalized.split('||').map((alt) => {
    const results = alt
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((part) => satisfiesOne(v, part));
    if (results.includes(null)) return null;
    return results.includes(false) ? false : true;
  });
  if (alternatives.includes(true)) return true;
  return alternatives.includes(null) ? unknown : false;
}

function satisfiesOne(v, part) {
  if (part === '*' || part === 'x' || part === 'X') return true;
  const op = /^(\^|~|>=|<=|>|<|=)?(.*)$/.exec(part);
  const symbol = op?.[1] ?? '';
  const raw = op?.[2] ?? '';
  const x = /^(\d+)(?:\.(\d+|[xX*]))?(?:\.(\d+|[xX*]))?$/.exec(raw);
  if (x && (x[2] === undefined || /[xX*]/.test(x[2]) || x[3] === undefined || /[xX*]/.test(x[3]))) {
    const major = Number(x[1]);
    const minor = x[2] !== undefined && /^\d+$/.test(x[2]) ? Number(x[2]) : undefined;
    if (symbol === '' || symbol === '=') return v.n[0] === major && (minor === undefined || v.n[1] === minor);
    if (symbol === '^') return v.n[0] === major && (minor === undefined || v.n[1] >= minor);
    if (symbol === '~') return v.n[0] === major && (minor === undefined || v.n[1] === minor);
    const low = { n: [major, minor ?? 0, 0] };
    return symbol === '>='
      ? compare(v, low) >= 0
      : symbol === '>'
        ? v.n[0] > major || (minor !== undefined && v.n[0] === major && v.n[1] > minor)
        : symbol === '<'
          ? compare(v, low) < 0
          : compare(v, { n: [major, minor ?? 99999, 99999] }) <= 0;
  }
  const base = parse(raw);
  if (!base) return null;
  const c = compare(v, base);
  switch (symbol) {
    case '':
    case '=':
      return c === 0;
    case '>=':
      return c >= 0;
    case '>':
      return c > 0;
    case '<=':
      return c <= 0;
    case '<':
      return c < 0;
    case '~':
      return c >= 0 && v.n[0] === base.n[0] && v.n[1] === base.n[1];
    case '^': {
      if (c < 0) return false;
      if (base.n[0] > 0) return v.n[0] === base.n[0];
      if (base.n[1] > 0) return v.n[0] === 0 && v.n[1] === base.n[1];
      return v.n[0] === 0 && v.n[1] === 0 && v.n[2] === base.n[2];
    }
    default:
      return false;
  }
}

const UNCONSTRAINED = new Set(['', '*', 'x', 'X', 'latest']);

// parentOf names the package that owns a nested lockfile path: node_modules/a/node_modules/react -> a.
function parentOf(lockPath) {
  const parts = lockPath
    .split('node_modules/')
    .filter(Boolean)
    .map((p) => p.replace(/\/$/, ''));
  return parts.length > 1 ? parts.slice(0, -1).join(' > ') : '(hoisted root)';
}

// copiesFromLock lists every lockfile entry for a package name: [{ path, version, parent }].
function copiesFromLock(lock, name) {
  const found = [];
  for (const [path, entry] of Object.entries(lock.packages ?? {})) {
    if (path === `node_modules/${name}` || path.endsWith(`/node_modules/${name}`)) found.push({ path, version: entry.version, parent: parentOf(path) });
  }
  return found;
}

// copiesFromLs walks `npm ls --all --json`: an entry that carries `resolved` is a real install, a bare
// { version } entry is a dedupe reference to one.
function copiesFromLs(ls, name) {
  const found = [];
  const walk = (node, chain) => {
    for (const [dep, child] of Object.entries(node?.dependencies ?? {})) {
      if (dep === name && child.version && typeof child.resolved === 'string' && !child.resolved.startsWith('file:'))
        found.push({ version: child.version, resolved: child.resolved, chain: chain.join(' > ') || '(root)' });
      walk(child, [...chain, dep]);
    }
  };
  walk(ls, []);
  return found;
}

/**
 * checkPins is pure. input: { rootPackage, lock, ls, bundled, workspaces: [{ name, path, package }], reactNativePackage }.
 * Returns { errors: string[], warnings: string[], pins: Record<string,string> }.
 */
export function checkPins({ rootPackage, lock, ls, bundled, workspaces = [], reactNativePackage }) {
  const errors = [];
  const warnings = [];
  const overrides = rootPackage?.overrides ?? {};

  for (const name of REACT_PACKAGES) {
    const value = overrides[name];
    if (value === undefined) errors.push(`root overrides: ${name} is not pinned`);
    else if (typeof value !== 'string' || !EXACT.test(value)) errors.push(`root overrides: ${name} is "${value}", not an exact version`);
  }

  const pins = {};
  for (const name of [...REACT_PACKAGES, ...SDK_BOUND]) {
    if (bundled?.[name] === undefined) errors.push(`Expo SDK data (bundledNativeModules.json) has no entry for ${name}`);
    else pins[name] = bundled[name];
  }
  for (const name of REACT_PACKAGES) {
    const value = overrides[name];
    if (pins[name] && typeof value === 'string' && EXACT.test(value) && value !== pins[name]) {
      errors.push(`root overrides: ${name} is ${value} but the installed Expo SDK pins ${pins[name]}`);
    }
  }

  for (const name of [...REACT_PACKAGES, ...SDK_BOUND]) {
    const copies = copiesFromLock(lock, name);
    const versions = [...new Set(copies.map((c) => c.version))];
    if (REACT_PACKAGES.includes(name) && copies.length > 1) {
      const extra = copies.filter((c) => c.parent !== '(hoisted root)');
      const who = (extra.length > 0 ? extra : copies.slice(1)).map((c) => `${c.version} pulled by ${c.parent} (${c.path})`).join('; ');
      errors.push(`lockfile: ${copies.length} copies of ${name} resolve (${versions.join(', ')}); extra copy: ${who}`);
    }
    for (const copy of copies) {
      if (pins[name] && copy.version !== pins[name]) {
        errors.push(
          `lockfile: ${name} ${copy.version} at ${copy.path} differs from the Expo SDK pin ${pins[name]}${copy.parent === '(hoisted root)' ? '' : ` (pulled by ${copy.parent})`}`,
        );
      }
    }
    if (REACT_PACKAGES.includes(name) && copies.length === 0) errors.push(`lockfile: ${name} is not resolved`);
  }

  if (ls) {
    for (const name of REACT_PACKAGES) {
      const real = copiesFromLs(ls, name);
      const distinct = new Map();
      for (const copy of real) if (!distinct.has(copy.resolved)) distinct.set(copy.resolved, copy);
      if (distinct.size > 1) {
        const who = [...distinct.values()].map((c) => `${c.version} under ${c.chain}`).join('; ');
        errors.push(`npm ls: ${distinct.size} distinct installs of ${name}: ${who}`);
      }
    }
  }

  const rnPeerReact = reactNativePackage?.peerDependencies?.react;
  if (rnPeerReact && pins.react && !satisfies(pins.react, rnPeerReact)) {
    errors.push(`react ${pins.react} does not satisfy the react-native peer range "${rnPeerReact}"`);
  }

  for (const workspace of workspaces) {
    const peers = workspace.package?.peerDependencies ?? {};
    for (const name of REACT_PACKAGES) {
      if (!(name in peers)) continue;
      const range = String(peers[name]).trim();
      if (UNCONSTRAINED.has(range)) errors.push(`${workspace.name}: peer ${name} "${range}" is unconstrained`);
      else if (pins[name] && !satisfies(pins[name], range)) errors.push(`${workspace.name}: peer ${name} "${range}" excludes the pinned ${pins[name]}`);
      else if (/^>=?\s*[\d.]+$/.test(range)) warnings.push(`${workspace.name}: peer ${name} "${range}" has no upper bound; a range that stops at the SDK minor keeps it honest`);
    }
    for (const section of ['dependencies', 'devDependencies']) {
      for (const name of [...REACT_PACKAGES, ...SDK_BOUND]) {
        const spec = workspace.package?.[section]?.[name];
        if (spec === undefined || !pins[name]) continue;
        if (EXACT.test(spec) && spec !== pins[name]) errors.push(`${workspace.name}: ${section}.${name} is ${spec} but the Expo SDK pins ${pins[name]}`);
        else if (REACT_PACKAGES.includes(name) && section === 'dependencies' && !EXACT.test(spec))
          errors.push(`${workspace.name}: dependencies.${name} "${spec}" is not an exact version`);
        else if (!EXACT.test(spec) && !satisfies(pins[name], spec)) errors.push(`${workspace.name}: ${section}.${name} "${spec}" excludes the Expo SDK pin ${pins[name]}`);
      }
    }
  }
  return { errors, warnings, pins };
}

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8'));
}

// loadCheckout gathers checkPins' input from a checkout on disk (the npm ls call is the only subprocess).
export function loadCheckout(root, { runLs = true } = {}) {
  const rootPackage = readJson(join(root, 'package.json'));
  const lockFile = join(root, 'package-lock.json');
  if (!existsSync(lockFile)) throw new Error('package-lock.json is missing');
  const bundledFile = join(root, 'node_modules/expo/bundledNativeModules.json');
  if (!existsSync(bundledFile)) throw new Error('node_modules/expo/bundledNativeModules.json is missing; run npm ci first');
  const rnFile = join(root, 'node_modules/react-native/package.json');
  const workspaces = [];
  for (const group of ['packages', 'apps']) {
    const dir = join(root, group);
    if (!existsSync(dir)) continue;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name, 'package.json');
      if (entry.isDirectory() && existsSync(file)) {
        const pkg = readJson(file);
        workspaces.push({ name: pkg.name ?? `${group}/${entry.name}`, path: `${group}/${entry.name}`, package: pkg });
      }
    }
  }
  let ls;
  if (runLs) {
    const result = spawnSync('npm', ['ls', 'react', 'react-dom', 'react-native', '--all', '--json'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    // npm ls exits 1 on a tree problem but still prints the tree; only unparsable output is a hard failure.
    try {
      ls = JSON.parse(result.stdout);
    } catch {
      throw new Error(`npm ls produced no JSON (exit ${result.status}): ${(result.stderr ?? '').slice(0, 300)}`);
    }
  }
  return {
    rootPackage,
    lock: readJson(lockFile),
    ls,
    bundled: readJson(bundledFile),
    workspaces,
    reactNativePackage: existsSync(rnFile) ? readJson(rnFile) : undefined,
  };
}

function main(argv) {
  const rootIndex = argv.indexOf('--root');
  const root = resolve(rootIndex >= 0 ? argv[rootIndex + 1] : join(dirname(fileURLToPath(import.meta.url)), '..'));
  let input;
  try {
    input = loadCheckout(root);
  } catch (error) {
    console.error(`check-pins: ${error.message}`);
    return 2;
  }
  const { errors, warnings, pins } = checkPins(input);
  for (const warning of warnings) console.warn(`check-pins: warning: ${warning}`);
  if (errors.length > 0) {
    for (const error of errors) console.error(`check-pins: ${error}`);
    console.error(`check-pins: ${errors.length} problem(s). The pins follow the installed Expo SDK; see "Pinned React and React Native" in AGENTS.md.`);
    return 1;
  }
  console.log(
    `check-pins: ok (${Object.entries(pins)
      .map(([name, version]) => `${name} ${version}`)
      .join(', ')})`,
  );
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
