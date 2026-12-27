import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { withCargoPath } from './readiness.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const seed = '599cb92babf740259d41b4fb4727b07c1fbee031...HEAD';
const checks = [
  ['npm', ['ci']],
  ['bash', ['scripts/check-no-dashes.sh', seed]],
  ['npm', ['run', 'check:pins']],
  ['npm', ['run', 'check:toolchain']],
  ['npm', ['run', 'test:scripts']],
  ['npm', ['run', 'check:manifest']],
  ['npm', ['run', 'check:competitive']],
  ['npm', ['run', 'check:a11y-matrix']],
  ['npm', ['run', 'check:adoption']],
  ['npm', ['run', 'check:conventions']],
  ['npm', ['run', 'check:boundaries']],
  ['node', ['scripts/api-standard.mjs']],
  ['node', ['scripts/portable-lock.mjs', '--check', 'package-lock.json']],
  ['npm', ['run', 'build']],
  ['npm', ['run', 'check:private-endpoints']],
  ['npm', ['run', 'typecheck']],
  ['npm', ['exec', '--', 'biome', 'check']],
];
const coverage = ['npm', ['run', 'test:coverage']];
// The web package takes as long as all the others together, so CI tests it beside them.
export const coveredWorkspaces = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  .workspaces.map((pattern) => pattern.replace(/\/\*$/, ''))
  .flatMap((directory) => readdirSync(join(root, directory)).map((name) => `${directory}/${name}`))
  .filter((path) => existsSync(join(root, path, 'package.json')) && JSON.parse(readFileSync(join(root, path, 'package.json'), 'utf8')).scripts?.['test:coverage']);
const coverageOf = (paths) => [
  ['npm', ['ci']],
  ['npm', ['run', 'build']],
  ['npm', ['run', 'test:coverage', ...paths.flatMap((path) => ['-w', path])]],
];
const packed = [
  ['npm', ['ci']],
  ['npm', ['run', 'build']],
  ['node', ['scripts/pack-check.mjs']],
];
const consumers = [
  ['npm', ['exec', '--', 'playwright', 'install', 'chromium'], 'packages/web'],
  ['node', ['scripts/fixtures.mjs']],
  ['node', ['scripts/csp-fixture.mjs']],
];
const tauri = [
  ['node', ['scripts/gate-tauri.mjs']],
  ['node', ['scripts/fixtures.mjs', '--only', 'tauri']],
  ['node', ['scripts/gate-tauri.mjs', '--check-binary']],
];
// `ci` and `pack` are the whole gate. The phases after them are the parts CI runs side by side; each starts from a clean
// install, and together they hold every step.
export const phases = {
  install: [
    ['npm', ['ci']],
    ['node', ['scripts/portable-lock.mjs', '--check', 'package-lock.json']],
  ],
  ci: [...checks, coverage],
  pack: [...packed, ...consumers, ...tauri],
  checks,
  'unit-web': coverageOf(['packages/web']),
  'unit-rest': coverageOf(coveredWorkspaces.filter((path) => path !== 'packages/web')),
  consumers: [...packed, ...consumers],
  'pack-tauri': [...packed, ...tauri],
};

export function runGate(steps, { cwd = root, env = process.env, spawn = spawnSync } = {}) {
  for (const [command, args, directory] of steps) {
    console.log(`gate: ${command} ${args.join(' ')}${directory ? ` (cwd ${directory})` : ''}`);
    const npmEntry = command === 'npm' && /\.[cm]?js$/i.test(env.npm_execpath ?? '') ? env.npm_execpath : null;
    const executable = command === 'node' || npmEntry ? process.execPath : command;
    const arguments_ = npmEntry ? [npmEntry, ...args] : args;
    const result = spawn(executable, arguments_, {
      cwd: directory ? join(cwd, directory) : cwd,
      env,
      stdio: 'inherit',
    });
    if (result.error) {
      console.error(`gate: could not start ${command}: ${result.error.code ?? 'spawn-error'}`);
      return 1;
    }
    if (result.status !== 0) {
      console.error(`gate: ${command} failed (${result.signal ?? result.status ?? 'unknown'})`);
      return result.status ?? 1;
    }
  }
  return 0;
}

// A CSP proof holds an installed app of about 300 MB. After a good run only its report is worth keeping.
export function keepProofReport(proofDir) {
  if (!existsSync(join(proofDir, 'csp-report.json'))) return;
  for (const name of readdirSync(proofDir)) {
    if (name !== 'csp-report.json') rmSync(join(proofDir, name), { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  if (args.length && (args.length !== 2 || args[0] !== '--phase' || !Object.hasOwn(phases, args[1]))) {
    console.error(`usage: npm run gate [-- --phase ${Object.keys(phases).join('|')}]`);
    process.exit(2);
  }
  const selected = args.length ? phases[args[1]] : [...phases.ci, ...phases.pack];
  const proofDir = join(root, `.csp-proof-${Date.now()}-${process.pid}`);
  const env = { ...withCargoPath(process.env), RICE_UI_CSP_PROOF_DIR: process.env.RICE_UI_CSP_PROOF_DIR ?? proofDir };
  process.exitCode = runGate(selected, { env });
  if (process.exitCode === 0) keepProofReport(proofDir);
}
