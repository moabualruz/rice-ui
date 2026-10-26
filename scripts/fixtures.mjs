// fixtures.mjs [--only web|expo|node|embed|tauri]: run the consumer fixtures of fixtures/ against the packed tarballs of
// scripts/pack-check.mjs (ticket rice-ui-v1/06). Each fixture is copied to <pack dir>/fixtures/<name>, gets file:
// dependencies on the tarballs (and overrides, so a sibling dependency such as web -> tokens also resolves to the
// tarball instead of the registry), is installed, and its check.mjs runs. Afterwards the copy is verified: no
// node_modules entry is a symlink (a workspace link would mean the fixture did not test the tarball) and every
// @moabualruz package in it is a real directory of the tarball's version.
//
//   RICE_UI_PACK_DIR  as for pack-check (default <repo>/.pack); run pack-check first
//   --registry URL    install the four packages from this registry (the Nexus npm-group after the first publish, ticket
//                     rice-ui-v1/12) instead of from the tarballs; the version and integrity are those of the pack report,
//                     and the lockfile of each fixture must resolve every @moabualruz package from that registry
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { consumerInstallArgs, consumerRegistryMode } from './pack-lib.mjs';
import { portableLock } from './portable-lock.mjs';
import { vendorTemplate } from './vendor-template.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = resolve(process.env.RICE_UI_PACK_DIR ?? join(repo, '.pack'));
const reportPath = join(out, 'pack-report.json');
if (!existsSync(reportPath)) {
  console.error(`fixtures: ${reportPath} not found; run node scripts/pack-check.mjs first`);
  process.exit(2);
}
const pack = JSON.parse(readFileSync(reportPath, 'utf8'));
const tarballs = Object.fromEntries(pack.packages.map((p) => [p.name.replace('@moabualruz/rice-ui-', ''), { name: p.name, version: p.version, path: join(out, p.filename) }]));
const registry = process.argv.includes('--registry') ? process.argv[process.argv.indexOf('--registry') + 1] : undefined;
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : undefined;
const available = ['node', 'web', 'expo', 'embed', 'tauri'];
if (process.argv.includes('--only') && !available.includes(only)) {
  console.error(`fixtures: --only requires ${available.join('|')}`);
  process.exit(2);
}
const names = available.filter((n) => (only ? n === only : n !== 'tauri'));
if (names.includes('node') || names.includes('adoption')) {
  const shared = join(out, 'fixtures', 'shared');
  rmSync(shared, { recursive: true, force: true });
  mkdirSync(dirname(shared), { recursive: true });
  cpSync(join(repo, 'fixtures/shared'), shared, { recursive: true });
}
const failures = [];
const results = [];

function run(command, args, cwd, label) {
  const started = Date.now();
  const r = spawnSync(command, args, { cwd, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  const text = `${r.stdout}${r.stderr}`;
  console.log(`${label}: exit ${r.status} in ${((Date.now() - started) / 1000).toFixed(1)} s`);
  return { status: r.status ?? 1, text, ms: Date.now() - started };
}

function symlinksIn(nm) {
  const found = [];
  for (const entry of readdirSync(nm)) {
    if (entry === '.bin' || entry === '.package-lock.json' || entry === '.cache') continue;
    const p = join(nm, entry);
    if (lstatSync(p).isSymbolicLink()) found.push(p);
    else if (entry.startsWith('@')) {
      for (const sub of readdirSync(p)) if (lstatSync(join(p, sub)).isSymbolicLink()) found.push(join(p, sub));
    }
  }
  return found;
}

for (const name of names) {
  const dir = join(out, 'fixtures', name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dirname(dir), { recursive: true });
  let pkg;
  if (name === 'tauri') {
    vendorTemplate('tauri-shell', dir);
    pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    for (const t of Object.values(tarballs)) {
      if (!pkg.dependencies[t.name]) continue;
      if (pkg.dependencies[t.name] !== t.version) throw new Error(`${t.name}: template and tarball versions differ`);
      pkg.dependencies[t.name] = registry ? t.version : `file:${t.path}`;
    }
  } else {
    cpSync(join(repo, 'fixtures', name), dir, { recursive: true });
    const tpl = readFileSync(join(dir, 'package.template.json'), 'utf8');
    rmSync(join(dir, 'package.template.json'));
    pkg = JSON.parse(tpl.replace(/@@TARBALL:(\w+)@@/g, (_m, k) => (registry ? tarballs[k].version : `file:${tarballs[k].path}`)));
  }
  for (const t of Object.values(tarballs)) pkg.overrides[t.name] = registry ? t.version : `file:${t.path}`;
  writeFileSync(join(dir, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
  writeFileSync(join(dir, '.npmrc'), `replace-registry-host=${consumerRegistryMode(Boolean(registry))}\n`);

  const result = { fixture: name, install: null, portableLock: null, reinstall: null, check: null, isolation: null };
  const registryArgs = consumerInstallArgs(registry);
  const install = run(
    'npm',
    ['install', '--no-audit', '--no-fund', '--no-workspaces', '--ignore-scripts=false', ...registryArgs],
    dir,
    `${name}: npm install${registry ? ` from ${registry}` : ''}`,
  );
  result.install = { exit: install.status, ms: install.ms };
  if (install.status !== 0) {
    failures.push(`${name}: npm install failed:\n${install.text.split('\n').slice(-12).join('\n')}`);
    results.push(result);
    continue;
  }
  const iso = [];
  const nm = join(dir, 'node_modules');
  for (const link of symlinksIn(nm)) iso.push(`symlink in node_modules: ${link.slice(dir.length + 1)}`);
  for (const t of Object.values(tarballs)) {
    const p = join(nm, t.name, 'package.json');
    if (!existsSync(p)) continue;
    if (lstatSync(join(nm, t.name)).isSymbolicLink()) iso.push(`${t.name} is a symlink`);
    const installed = JSON.parse(readFileSync(p, 'utf8'));
    if (installed.version !== t.version) iso.push(`${t.name}: installed ${installed.version}, tarball ${t.version}`);
  }
  for (const used of Object.keys(pkg.dependencies).filter((d) => d.startsWith('@moabualruz/'))) {
    if (!existsSync(join(nm, used, 'package.json'))) iso.push(`${used} is not installed in the fixture`);
  }
  if (registry) {
    const lock = JSON.parse(readFileSync(join(dir, 'package-lock.json'), 'utf8'));
    for (const t of Object.values(tarballs)) {
      const entry = lock.packages?.[`node_modules/${t.name}`];
      if (!entry) continue;
      if (typeof entry.resolved !== 'string' || !entry.resolved.startsWith(registry)) iso.push(`${t.name} resolved from ${String(entry.resolved)}, not ${registry}`);
      const expected = pack.packages.find((p) => p.name === t.name)?.integrity;
      if (expected && entry.integrity !== expected) iso.push(`${t.name}: lockfile integrity differs from the pack report`);
    }
  }
  result.isolation = iso;
  if (iso.length > 0) {
    failures.push(`${name}: isolation: ${iso.join('; ')}`);
    results.push(result);
    continue;
  }
  console.log(`${name}: isolation ok (no symlinked node_modules entry; @moabualruz packages are the tarballs' versions)`);

  const lockPath = join(dir, 'package-lock.json');
  result.portableLock = { rewritten: portableLock(lockPath) };
  const portableBytes = readFileSync(lockPath);
  const reinstall = run('npm', ['ci', '--no-audit', '--no-fund', '--no-workspaces', '--ignore-scripts=false', ...registryArgs], dir, `${name}: portable lock npm ci`);
  result.reinstall = { exit: reinstall.status, ms: reinstall.ms, lockUnchanged: portableBytes.equals(readFileSync(lockPath)) };
  if (reinstall.status !== 0 || !result.reinstall.lockUnchanged) {
    failures.push(`${name}: portable lock reinstall failed or changed the lock:\n${reinstall.text.split('\n').slice(-12).join('\n')}`);
    results.push(result);
    continue;
  }
  portableLock(lockPath, true);

  let check;
  if (name === 'tauri') {
    const tests = run('npm', ['test'], dir, `${name}: template tests`);
    const native = tests.status === 0 ? run('npm', ['run', process.platform === 'darwin' ? 'desktop:macos' : 'desktop:binary'], dir, `${name}: native Release`) : null;
    check = { status: native?.status ?? tests.status, ms: tests.ms + (native?.ms ?? 0), text: `${tests.text}\n${native?.text ?? ''}` };
    writeFileSync(join(dir, 'native-proof.log'), check.text);
  } else {
    check = run('node', ['check.mjs'], dir, `${name}: check`);
  }
  console.log(check.text.trim().split('\n').slice(-12).join('\n'));
  result.check = { exit: check.status, ms: check.ms, tail: check.text.trim().split('\n').slice(-8) };
  if (check.status !== 0) failures.push(`${name}: check failed:\n${check.text.split('\n').slice(-25).join('\n')}`);
  results.push(result);
}
writeFileSync(
  join(out, registry ? 'fixtures-registry-report.json' : 'fixtures-report.json'),
  `${JSON.stringify({ generatedAt: new Date().toISOString(), source: registry ?? 'tarballs', results, failures }, null, 2)}\n`,
);
if (failures.length > 0) {
  for (const f of failures) console.error(`FAIL ${f}`);
  process.exit(1);
}
console.log('fixtures: ok');
