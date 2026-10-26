import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { portableLock } from './portable-lock.mjs';
import { verifyTemplate } from './vendor-template.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const fixture = join(root, 'fixtures/adoption');
const version = '0.5.0';
const packages = ['core', 'native', 'tokens', 'web'].map((name) => `@moabualruz/rice-ui-${name}`);
// The tracked fixture names no real registry: its private package URLs and scope binding carry this reserved placeholder, and a run binds the
// operator's npm-group registry (from the environment) into its own copy.
export const PLACEHOLDER_REGISTRY = 'http://registry.invalid/repository/npm-group/';

export function adoptionRegistry(env = process.env) {
  const value = env.RICE_UI_ADOPTION_REGISTRY ?? env.NPM_CONFIG_REGISTRY ?? env.npm_config_registry ?? '';
  const url = URL.canParse(value) ? new URL(value) : null;
  assert.ok(
    url && /^https?:$/.test(url.protocol) && url.pathname.replace(/\/?$/, '/') === '/repository/npm-group/',
    'adoption: set NPM_CONFIG_REGISTRY (or RICE_UI_ADOPTION_REGISTRY) to the private npm-group registry',
  );
  assert.ok(
    !url.username && !url.password && !url.search && url.hostname !== new URL(PLACEHOLDER_REGISTRY).hostname,
    'adoption: the registry URL must carry no credentials, query or placeholder host',
  );
  return `${url.origin}${url.pathname.replace(/\/?$/, '/')}`;
}

export function bindRegistry(directory, registry) {
  for (const file of ['package-lock.json', '.npmrc']) {
    const path = join(directory, file);
    writeFileSync(path, readFileSync(path, 'utf8').replaceAll(PLACEHOLDER_REGISTRY, registry));
  }
}

export function checkAdoption(directory = fixture, installed = false, registry = PLACEHOLDER_REGISTRY) {
  const pkg = JSON.parse(readFileSync(join(directory, 'package.json'), 'utf8'));
  const lock = JSON.parse(readFileSync(join(directory, 'package-lock.json'), 'utf8'));
  assert.equal(pkg.workspaces, undefined, 'adoption fixture cannot use workspaces');
  assert.equal(lock.lockfileVersion, 3, 'adoption fixture requires npm lock v3');
  assert.deepEqual(lock.packages[''].dependencies, pkg.dependencies, 'committed lock differs from the product pins');
  const installRoot = join(realpathSync(directory), 'node_modules');
  if (installed) {
    const stat = lstatSync(installRoot, { throwIfNoEntry: false });
    assert.ok(stat?.isDirectory() && !stat.isSymbolicLink(), 'node_modules root must be a real nonsymlink directory');
    assert.equal(realpathSync(installRoot), installRoot, 'node_modules root escaped the canonical consumer');
  }
  for (const [path, entry] of Object.entries(lock.packages)) {
    assert.ok(!entry.link, `${path}: workspace link is forbidden`);
    assert.ok(!entry.resolved || /^https?:\/\//.test(entry.resolved), `${path}: only registry-installed dependencies are permitted`);
    if (installed && path) {
      assert.ok(path.startsWith('node_modules/'), 'package path must be inside the independent install');
      const actual = join(directory, path);
      const stat = lstatSync(actual, { throwIfNoEntry: false });
      assert.ok(stat || entry.optional === true, `${path}: required package missing`);
      if (!stat) continue;
      assert.ok(!stat.isSymbolicLink(), `${path}: symlink is forbidden`);
      assert.ok(realpathSync(actual).startsWith(`${realpathSync(join(directory, 'node_modules'))}${sep}`), `${path}: package escaped the independent install`);
    }
  }
  for (const name of packages) {
    assert.equal(pkg.dependencies[name], version, `${name}: requires the published exact version`);
    const entry = lock.packages[`node_modules/${name}`];
    assert.equal(entry?.version, version, `${name}: missing or wrong locked version`);
    const url = new URL(entry.resolved);
    assert.ok(entry.resolved.startsWith(registry), `${name}: lock must reference the private registry`);
    assert.equal(url.username, '', 'registry credentials must not be committed');
    assert.equal(url.password, '', 'registry credentials must not be committed');
    assert.equal(url.search, '', 'registry query parameters must not be committed');
    assert.ok(url.pathname.startsWith('/repository/npm-group/'), `${name}: not the approved private registry path`);
    assert.match(entry.integrity, /^sha512-[A-Za-z0-9+/]+={0,2}$/, `${name}: missing integrity lock`);
    if (installed) assert.equal(JSON.parse(readFileSync(join(directory, 'node_modules', name, 'package.json'), 'utf8')).version, version);
  }
  const template = verifyTemplate(join(directory, 'mobile/template'));
  assert.equal(template.template, 'expo-app');
  assert.equal(template.version, version, 'fixture template release differs from package pins');
  portableLock(join(directory, 'package-lock.json'), true);
  return { version, template: template.tag, packages: packages.length };
}

function run(command, args, directory) {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toLowerCase().replaceAll('_', '-') !== 'npm-config-replace-registry-host'));
  const result = spawnSync(command, args, {
    cwd: directory,
    stdio: 'inherit',
    env: { ...env, npm_config_replace_registry_host: 'never', CI: '1', EXPO_NO_TELEMETRY: '1' },
  });
  assert.equal(result.status, 0, `adoption: ${command} ${args.join(' ')} failed (${result.signal ?? result.status ?? result.error?.code})`);
}

export { run as runAdoptionCommand };

export function stageAdoption(output) {
  assert.ok(!existsSync(output), 'adoption proof output must be a new directory');
  mkdirSync(dirname(output), { recursive: true });
  cpSync(fixture, output, {
    recursive: true,
    filter: (path) => !['node_modules', 'dist-web', 'dist-mobile'].some((name) => path === join(fixture, name) || path.startsWith(`${join(fixture, name)}${sep}`)),
  });
  cpSync(join(root, 'fixtures/shared'), join(dirname(output), 'shared'), { recursive: true });
}

export function runAdoption(output) {
  checkAdoption();
  stageAdoption(output);
  const registry = adoptionRegistry();
  bindRegistry(output, registry);
  const lock = readFileSync(join(output, 'package-lock.json'));
  run('npm', ['ci', '--no-workspaces', '--no-audit', '--no-fund'], output);
  assert.ok(lock.equals(readFileSync(join(output, 'package-lock.json'))), 'npm ci changed the committed product lock');
  checkAdoption(output, true, registry);
  const paths = readFileSync(join(output, 'shared/paths.ts'));
  run('npm', ['run', 'gen:api'], output);
  assert.ok(paths.equals(readFileSync(join(output, 'shared/paths.ts'))), 'generated product API types drifted');
  for (const step of ['typecheck', 'build:web', 'build:mobile']) run('npm', ['run', step], output);
  run('node', ['check.mjs'], output);
  console.log('adoption: independent published 0.5.0 web/Expo fixture PASS; native device flow not run');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (process.argv.length === 3 && process.argv[2] === '--check') console.log(checkAdoption());
    else if (process.argv.length === 2) runAdoption(join(resolve(process.env.RICE_UI_PACK_DIR ?? join(root, '.pack')), 'adoption'));
    else throw new Error('usage: node scripts/adoption.mjs [--check]');
  } catch (error) {
    console.error(error.code ? `adoption: ${error.code}` : error.message);
    process.exitCode = 1;
  }
}
