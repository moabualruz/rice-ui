import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { accessSync, constants, lstatSync, readFileSync, realpathSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { delimiter, dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const LOCAL_TOOLS = ['biome', 'tsc', 'vitest', 'jest', 'vite', 'playwright', 'tauri'];
export const GENERATED_INPUTS = [
  ['packages/core/test/fixtures/items.paths.ts', 'npm run gen:fixture --workspace @moabualruz/rice-ui-core'],
  ['packages/tokens/src/values.ts', 'npm run gen:tokens'],
  ['packages/tokens/src/tokens.stylex.ts', 'npm run gen:tokens'],
  ['packages/web/src/manifest/components.json', 'npm run gen:manifest'],
];

// The gate runs Rust tools from a rustup install even when the caller's PATH lacks it, so readiness looks in the same place.
export function withCargoPath(env = process.env) {
  return { ...env, PATH: `${join(env.HOME || homedir(), '.cargo', 'bin')}${delimiter}${env.PATH ?? ''}` };
}

function executable(command, env) {
  for (const directory of (env.PATH ?? '').split(delimiter).filter(Boolean)) {
    const candidate = resolve(directory, command);
    try {
      accessSync(candidate, constants.X_OK);
      if (statSync(candidate).isFile()) return realpathSync(candidate);
    } catch {}
  }
  return undefined;
}

function ownedFile(root, relative) {
  try {
    const file = resolve(root, relative);
    if (isAbsolute(relative) || !file.startsWith(`${root}${sep}`) || !realpathSync(file).startsWith(`${root}${sep}`)) return false;
    return lstatSync(file).isFile() && statSync(file).size > 0;
  } catch {
    return false;
  }
}

export function checkReadiness(directory, env = process.env) {
  const problems = [];
  const need = (condition, piece, repair) => {
    if (!condition) problems.push(`${piece}; fix: ${repair}`);
  };
  let root;
  try {
    root = realpathSync(directory);
  } catch {
    return ['owning Git checkout unavailable; fix: workspace-doctor map'];
  }
  const native = (command, args) => spawnSync(command, args, { cwd: root, env, encoding: 'utf8', timeout: 5000, maxBuffer: 64 * 1024 });
  const readJson = (relative) => {
    try {
      return ownedFile(root, relative) ? JSON.parse(readFileSync(join(root, relative), 'utf8')) : undefined;
    } catch {
      return undefined;
    }
  };
  const pkg = readJson('package.json');
  need(
    pkg?.name === 'rice-ui' && pkg.private === true && typeof pkg.scripts?.gate === 'string' && ownedFile(root, 'scripts/gate.mjs'),
    'rice-ui runner metadata unavailable',
    'restore the owning checkout; workspace-doctor map',
  );
  const prePushOwned = ownedFile(root, '.githooks/pre-push');
  need(prePushOwned, 'project pre-push readiness wiring unavailable', 'restore the owning checkout; workspace-doctor map');
  let prePushExecutable = false;
  if (prePushOwned) {
    try {
      accessSync(join(root, '.githooks/pre-push'), constants.X_OK);
      prePushExecutable = true;
    } catch {}
  }
  need(prePushExecutable, 'project pre-push hook is not executable', 'chmod +x .githooks/pre-push');

  let nodeOwned = false;
  try {
    const requestedNode = readFileSync(join(root, '.node-version'), 'utf8').trim();
    if (/^\d+\.\d+\.\d+$/.test(requestedNode) && requestedNode === process.versions.node && executable('mise', env)) {
      const installation = native('mise', ['where', `node@${requestedNode}`]);
      if (installation.status === 0 && isAbsolute(installation.stdout.trim())) {
        const active = realpathSync(process.execPath);
        nodeOwned = realpathSync(join(installation.stdout.trim(), 'bin/node')) === active && executable('node', env) === active;
      }
    }
  } catch {}
  need(nodeOwned, 'mise Node does not match .node-version and PATH', 'mise exec "node@$(cat .node-version)" -- npm run check:ready');

  const npmPin = pkg?.packageManager?.match(/^npm@(\d+\.\d+\.\d+)$/)?.[1];
  const npm = executable('npm', env) ? native('npm', ['--version']) : undefined;
  need(
    npmPin && npm?.status === 0 && npm.stdout.trim() === npmPin,
    'approved native npm unavailable',
    npmPin ? `restore npm@${npmPin} in the mise Node installation` : 'restore the exact packageManager in package.json',
  );
  for (const command of ['git', 'bash', 'cargo', 'rustc'])
    need(
      executable(command, command === 'cargo' || command === 'rustc' ? withCargoPath(env) : env),
      `${command} executable unavailable`,
      command === 'cargo' || command === 'rustc' ? 'rustup toolchain install stable' : 'restore the native tool PATH and rerun npm run check:ready',
    );

  if (executable('git', env)) {
    const gitRoot = native('git', ['rev-parse', '--show-toplevel']);
    let sameRoot = false;
    try {
      sameRoot = gitRoot.status === 0 && realpathSync(gitRoot.stdout.trim()) === root;
    } catch {}
    need(sameRoot, 'not the owning Git checkout', 'workspace-doctor map');
    const hooks = native('git', ['config', '--get', 'core.hooksPath']);
    need(hooks.status === 0 && resolve(root, hooks.stdout.trim()) === join(root, '.githooks'), 'committed hooks are not active', 'git config core.hooksPath .githooks');
    const submodules = native('git', ['submodule', 'status', '--recursive']);
    need(submodules.status === 0 && !/^[-U]/m.test(submodules.stdout), 'declared submodules are not materialized', 'git submodule update --init --recursive');
  }

  let modulesOwned = false;
  try {
    const modules = join(root, 'node_modules');
    modulesOwned = lstatSync(modules).isDirectory() && !lstatSync(modules).isSymbolicLink() && realpathSync(modules) === modules;
  } catch {}
  need(modulesOwned, 'own node_modules directory unavailable', 'npm ci');
  if (modulesOwned) {
    for (const tool of LOCAL_TOOLS) {
      let present = false;
      try {
        const file = join(root, 'node_modules/.bin', tool);
        accessSync(file, constants.X_OK);
        present = statSync(file).isFile() && realpathSync(file).startsWith(`${join(root, 'node_modules')}${sep}`);
      } catch {}
      need(present, `local ${tool} runner unavailable`, 'npm ci');
    }
  }

  const lock = readJson('package-lock.json');
  need(lock?.lockfileVersion === 3 && lock.packages?.[''], 'workspace lock unavailable', 'npm install --package-lock-only --ignore-scripts');
  for (const relative of Object.keys(lock?.packages ?? {}).filter((path) => /^(packages|apps)\/[^/]+$/.test(path))) {
    need(ownedFile(root, `${relative}/package.json`), 'workspace source unavailable', 'restore the owning checkout; git submodule update --init --recursive');
  }
  for (const [relative, repair] of GENERATED_INPUTS) need(ownedFile(root, relative), `generated input ${relative} unavailable`, repair);

  const vendor = readJson('.agent-dry/vendor.json');
  let vendorValid = Array.isArray(vendor?.files) && vendor.files.length > 0;
  for (const entry of vendor?.files ?? []) {
    if (typeof entry.path !== 'string' || !ownedFile(root, entry.path)) {
      vendorValid = false;
      continue;
    }
    const actual = createHash('sha256')
      .update(readFileSync(join(root, entry.path)))
      .digest('hex');
    if (actual !== entry.sha256) vendorValid = false;
  }
  need(vendorValid, 'vendored bootstrap helper integrity unavailable', 'agent-dry vendor check-no-dashes --into . --as scripts/check-no-dashes.sh');
  return problems;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length !== 2) throw new Error('usage');
    const problems = checkReadiness(resolve(dirname(fileURLToPath(import.meta.url)), '..'));
    for (const problem of problems) console.error(`readiness: ${problem}`);
    if (problems.length === 0) console.log('readiness: ready');
    process.exitCode = problems.length === 0 ? 0 : 1;
  } catch {
    console.error('readiness: unreadable bootstrap metadata; inspect the owning checkout with git status --short');
    process.exitCode = 1;
  }
}
