import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertIndependentOutput, assertInstalled, bindPackages, sha256 } from '../fixtures/csp/contract.mjs';
import { consumerRegistryMode } from './pack-lib.mjs';
import { portableLock } from './portable-lock.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const values = {};
for (let index = 0; index < args.length; index += 2) {
  assert.ok(
    ['--pack-dir', '--proof-dir'].includes(args[index]) && args[index + 1] && !args[index + 1].startsWith('--'),
    'usage: node scripts/csp-fixture.mjs --pack-dir <pack> --proof-dir <new-owned-output>',
  );
  assert.ok(!values[args[index]], `duplicate option ${args[index]}`);
  values[args[index]] = args[index + 1];
}
assert.equal(process.versions.node.split('.')[0], '24', 'CSP fixture requires Node 24');
const packDir = resolve(values['--pack-dir'] ?? process.env.RICE_UI_PACK_DIR ?? join(repo, '.pack'));
const output = values['--proof-dir'] ?? process.env.RICE_UI_CSP_PROOF_DIR;
assert.ok(output, '--proof-dir or RICE_UI_CSP_PROOF_DIR must name a new independent output directory');
const proofDir = resolve(output);
assertIndependentOutput(packDir, proofDir);
assert.ok(!existsSync(proofDir), 'proof directory already exists; retain it and select a new output');
const binding = bindPackages(packDir);
mkdirSync(dirname(proofDir), { recursive: true });
cpSync(join(repo, 'fixtures/csp'), proofDir, {
  recursive: true,
  errorOnExist: true,
  force: false,
});
const template = readFileSync(join(proofDir, 'package.template.json'), 'utf8');
const tarballs = Object.fromEntries(binding.packages.map((entry) => [entry.name.split('rice-ui-')[1], `file:${entry.path}`]));
const pkg = JSON.parse(template.replace(/@@TARBALL:(\w+)@@/g, (_match, name) => tarballs[name] ?? 'MISSING_TARBALL'));
for (const entry of binding.packages) pkg.overrides[entry.name] = `file:${entry.path}`;
writeFileSync(join(proofDir, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
rmSync(join(proofDir, 'package.template.json'));
writeFileSync(
  join(proofDir, 'proof-input.json'),
  `${JSON.stringify({ ...binding, fixtureSourceSha256: sha256(readFileSync(join(proofDir, 'src/main.tsx'))), contractSourceSha256: sha256(readFileSync(join(proofDir, 'contract.mjs'))), checkSourceSha256: sha256(readFileSync(join(proofDir, 'check.mjs'))), runnerSourceSha256: sha256(readFileSync(fileURLToPath(import.meta.url))), portableLockSourceSha256: sha256(readFileSync(join(repo, 'scripts/portable-lock.mjs'))) }, null, 2)}\n`,
);

const publicRegistry = new URL(process.env.RICE_UI_CSP_PUBLIC_REGISTRY ?? 'https://registry.npmjs.org/');
assert.ok(
  ['https:', 'http:'].includes(publicRegistry.protocol) && !publicRegistry.username && !publicRegistry.password && !publicRegistry.search && !publicRegistry.hash,
  'public registry must be a credential-free HTTP(S) endpoint',
);
const npmHome = join(proofDir, '.npm-home');
mkdirSync(npmHome);
const npmConfig = join(npmHome, 'empty.npmrc');
writeFileSync(npmConfig, '');
const npmEnv = {
  PATH: process.env.PATH,
  HOME: npmHome,
  ...(process.env.TMPDIR ? { TMPDIR: process.env.TMPDIR } : {}),
  ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
};
const npmArgs = [
  '--no-audit',
  '--no-fund',
  '--no-workspaces',
  `--replace-registry-host=${consumerRegistryMode()}`,
  `--registry=${publicRegistry.href}`,
  `--userconfig=${npmConfig}`,
  '--globalconfig=/dev/null',
  `--cache=${join(npmHome, 'cache')}`,
];
function run(command, arguments_, label, env = process.env) {
  const result = spawnSync(command, arguments_, {
    cwd: proofDir,
    env,
    encoding: 'utf8',
    timeout: 300_000,
    maxBuffer: 4 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  writeFileSync(join(proofDir, `${label}.log`), `${result.stdout ?? ''}${result.stderr ?? ''}`);
  assert.equal(result.status, 0, `${label} failed (${result.error?.code ?? result.signal ?? result.status}); retained log: ${join(proofDir, `${label}.log`)}`);
  console.log(result.stdout.trim().split('\n').slice(-5).join('\n'));
}
run('npm', ['install', '--package-lock-only', '--ignore-scripts', ...npmArgs], 'lock', npmEnv);
portableLock(join(proofDir, 'package-lock.json'));
portableLock(join(proofDir, 'package-lock.json'), true);
run('npm', ['ci', ...npmArgs], 'install', npmEnv);
portableLock(join(proofDir, 'package-lock.json'), true);
assertInstalled(proofDir, binding);
run(process.execPath, ['check.mjs'], 'check');
assert.deepEqual(bindPackages(packDir), binding, 'packed inputs changed during CSP proof');
console.log(`CSP packed fixture passed: ${join(proofDir, 'csp-report.json')}`);
