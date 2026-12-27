import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { coveredWorkspaces, keepProofReport, phases, runGate } from './gate.mjs';

const labels = (phase) => phases[phase].map(([command, args]) => `${command} ${args.join(' ')}`);

test('a finished CSP proof keeps its report and nothing else; one without a report stays whole', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rice-ui-proof-'));
  try {
    mkdirSync(join(dir, 'node_modules/react'), { recursive: true });
    writeFileSync(join(dir, 'node_modules/react/index.js'), '');
    writeFileSync(join(dir, 'install.log'), '');
    keepProofReport(dir);
    assert.deepEqual(readdirSync(dir).sort(), ['install.log', 'node_modules']);
    writeFileSync(join(dir, 'csp-report.json'), '{}');
    keepProofReport(dir);
    assert.deepEqual(readdirSync(dir), ['csp-report.json']);
    keepProofReport(join(dir, 'missing'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('canonical CI order builds before dependent checks and retains all native steps', () => {
  assert.deepEqual(labels('ci'), [
    'npm ci',
    'bash scripts/check-no-dashes.sh 599cb92babf740259d41b4fb4727b07c1fbee031...HEAD',
    'npm run check:pins',
    'npm run check:toolchain',
    'npm run test:scripts',
    'npm run check:manifest',
    'npm run check:competitive',
    'npm run check:a11y-matrix',
    'npm run check:adoption',
    'npm run check:conventions',
    'npm run check:boundaries',
    'node scripts/api-standard.mjs',
    'node scripts/portable-lock.mjs --check package-lock.json',
    'npm run build',
    'npm run check:private-endpoints',
    'npm run typecheck',
    'npm exec -- biome check',
    'npm run test:coverage',
  ]);
  assert.deepEqual(labels('pack'), [
    'npm ci',
    'npm run build',
    'node scripts/pack-check.mjs',
    'npm exec -- playwright install chromium',
    'node scripts/fixtures.mjs',
    'node scripts/csp-fixture.mjs',
    'node scripts/gate-tauri.mjs',
    'node scripts/fixtures.mjs --only tauri',
    'node scripts/gate-tauri.mjs --check-binary',
  ]);
  assert.equal(phases.pack[3][2], 'packages/web');
});

test('the phases CI runs side by side hold exactly the steps of the whole gate and each starts from a clean install', () => {
  const parts = ['checks', 'unit-web', 'unit-rest', 'consumers', 'pack-tauri'];
  const steps = (names) => [...new Set(names.flatMap(labels).filter((label) => !label.startsWith('npm run test:coverage')))].sort();
  assert.deepEqual(steps(parts), steps(['ci', 'pack']));
  const root = new URL('../', import.meta.url);
  const covered = ['packages', 'apps']
    .flatMap((directory) => readdirSync(new URL(directory, root)).map((name) => `${directory}/${name}`))
    .filter((path) => existsSync(new URL(`${path}/package.json`, root)) && readFileSync(new URL(`${path}/package.json`, root), 'utf8').includes('"test:coverage"'));
  const split = [...phases['unit-web'][2][1], ...phases['unit-rest'][2][1]].filter((argument) => argument.includes('/'));
  assert.deepEqual(split.sort(), covered.sort());
  assert.deepEqual(coveredWorkspaces.toSorted(), covered);
  for (const name of parts) assert.equal(labels(name)[0], 'npm ci', name);
});

test('CI calls the canonical phases instead of maintaining duplicate fast/pack sequences', () => {
  const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const ci = workflow.slice(workflow.indexOf('\n  ci:'), workflow.indexOf('\n  catalog:'));
  const pack = workflow.slice(workflow.indexOf('\n  pack:'));
  const runs = [...workflow.matchAll(/run: npm run gate -- --phase (\S+)/g)].map((match) => match[1]);
  assert.deepEqual(runs, ['checks', 'unit-${{', 'consumers', 'pack-tauri']);
  assert.match(pack, /rm -rf "\$\{\{ github\.workspace \}\}\/\.pack" "\$\{\{ github\.workspace \}\}\/\.csp-proof"/);
  assert.doesNotMatch(ci, /run: (?:npm run (?:build|typecheck|test:coverage)|npx biome)/);
  assert.doesNotMatch(pack, /run: node scripts\/(?:pack-check|fixtures)\.mjs/);
});

test('engine cache wiring retains every native install, audit and browser shard', () => {
  const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const engines = workflow.slice(workflow.indexOf('\n  engines:'), workflow.indexOf('\n  desktop-linux-launch:'));
  assert.equal((engines.match(/engine: firefox/g) ?? []).length, 8);
  assert.equal((engines.match(/engine: webkit/g) ?? []).length, 8);
  assert.equal((engines.match(/\bnpm ci\b/g) ?? []).length, 1);
  assert.match(engines, /runs-on: ubuntu-latest/);
  assert.match(engines, /\n {6}options: --init --shm-size=1g --memory=14g --memory-swap=14g --oom-score-adj=1000\n/);
  assert.ok(engines.indexOf('actions/setup-node@') < engines.indexOf('node scripts/npm-download-cache.mjs prepare'));
  assert.match(engines, /\n {6}max-parallel: 6\n/);
  assert.match(engines, /fail-fast: false/);
  assert.match(engines, /catalog shard [^\n]+\n {8}shell: bash\n {8}env:\n(?: {10}#[^\n]*\n)* {10}HOME: \/root\n/);
  assert.match(engines, /node scripts\/npm-download-cache\.mjs prepare/);
  assert.equal((engines.match(/node scripts\/npm-download-cache\.mjs check/g) ?? []).length, 2);
  assert.equal((engines.match(/path: \$\{\{ steps\.npm-cache\.outputs\.path \}\}/g) ?? []).length, 2);
  assert.equal((engines.match(/key: \$\{\{ steps\.npm-cache\.outputs\.key \}\}/g) ?? []).length, 2);
  assert.match(engines, /actions\/cache\/restore@0057852bfaa89a56745cba8c7296529d2fc39830/);
  assert.match(engines, /actions\/cache\/save@0057852bfaa89a56745cba8c7296529d2fc39830/);
  assert.ok(engines.indexOf('Validate restored npm download content') < engines.indexOf('npm ci'));
  assert.ok(engines.indexOf('Validate npm download content for export') < engines.indexOf('actions/cache/save@'));
  assert.ok(engines.indexOf('actions/cache/save@') < engines.indexOf('Download the catalog build'));
  assert.ok(engines.indexOf('Download the catalog build') < engines.indexOf('npx playwright test'));
  assert.match(engines, /\n {4}if: github\.event_name != 'pull_request' && needs\.changes\.outputs\.web == 'true'\n/);
  assert.match(engines, /PW_ENGINES=\$\{\{ matrix\.engine \}\}/);
  assert.match(engines, /--shard=\$\{\{ matrix\.shard \}\}\/\$\{\{ matrix\.total \}\}/);
  assert.doesNotMatch(engines, /--no-audit|--ignore-scripts|--offline|restore-keys:|node_modules\/|\.npmrc|_logs|self-hosted|\/opt\/mise/);
});

test('pull requests smoke both other engines in the container the main shards use', () => {
  const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const smoke = workflow.slice(workflow.indexOf('\n  engines-smoke:'), workflow.indexOf('\n  engines:'));
  const engines = workflow.slice(workflow.indexOf('\n  engines:'), workflow.indexOf('\n  desktop-linux-launch:'));
  const container = /\n {6}image: \S+\n {6}options: [^\n]+\n/;
  assert.match(smoke, container);
  assert.equal(smoke.match(container)[0], engines.match(container)[0]);
  assert.match(smoke, /\n {4}if: github\.event_name == 'pull_request' && needs\.changes\.outputs\.web == 'true'\n/);
  assert.match(smoke, /engine: \[firefox, webkit\]/);
  assert.match(smoke, /\n {10}HOME: \/root\n/);
});

test('public CI workflow uses ubuntu-latest, public npmjs registry, and zero self-hosted labels, secrets, or Nexus vars', () => {
  const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  assert.match(workflow, /NPM_CONFIG_REGISTRY: https:\/\/registry\.npmjs\.org\//);
  assert.doesNotMatch(workflow, /self-hosted|secrets\.|RICE_NPM_GROUP_REGISTRY|RICE_NPM_HOSTED_REGISTRY|RICE_UI_PUBLISH_REGISTRY/);
  assert.match(workflow, /\n {2}required:\n/);
});

test('release-nexus-check recipe enforces Nexus dry-run and private adoption outside public CI', () => {
  const justfile = readFileSync(new URL('../justfile', import.meta.url), 'utf8');
  assert.match(justfile, /release-nexus-check:\n[\s\S]*node scripts\/pack-check\.mjs --nexus-dry-run\n[\s\S]*node scripts\/adoption\.mjs/);
  const windows = readFileSync(new URL('../.github/workflows/windows-eval.yml', import.meta.url), 'utf8');
  assert.match(windows, /\non:\n {2}workflow_dispatch:/);
  assert.doesNotMatch(windows, /\n {2}pull_request:/);
});

test('no workflow of this public repository targets a self-hosted runner', () => {
  const directory = new URL('../.github/workflows/', import.meta.url);
  const files = readdirSync(directory).filter((name) => /\.ya?ml$/i.test(name));
  assert.ok(files.length > 0);
  for (const name of files) {
    const workflow = readFileSync(new URL(name, directory), 'utf8');
    // Any spelling of the key (quoted, flow style) must be the plain hosted form. Escapes, explicit keys and reusable
    // workflows could hide a runner from this check, so they are refused.
    assert.doesNotMatch(workflow, /^[^#\n]*"[^"\n]*\\[xuU][0-9a-fA-F]{2,8}[^"\n]*"\s*:|^\s*\?\s|^ {4}["']?uses["']?\s*:/m, name);
    const runners = workflow.match(/^.*runs-on.*$/gm) ?? [];
    for (const runner of runners) assert.match(runner, /^ {4}runs-on: (?:ubuntu|windows|macos)-latest$/, name);
  }
});

test('the catalog is built once per run and every catalog consumer downloads it', () => {
  const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const block = (name) => {
    const start = workflow.indexOf(`\n  ${name}:\n`);
    assert.notEqual(start, -1, `job ${name} not found`);
    const rest = workflow.slice(start + 1);
    const next = rest.slice(1).search(/\n {2}[a-z][a-z0-9-]*:\n/);
    return next === -1 ? rest : rest.slice(0, next + 1);
  };
  assert.equal((workflow.match(/npm run build-storybook/g) ?? []).length, 1);
  const build = block('catalog-build');
  assert.match(build, /npm run build-storybook -w @moabualruz\/rice-ui-web -- --stats-json "\$RUNNER_TEMP\/catalog-stats"\n/);
  // The graph names every story a pull request reaches; main has no base and checks them all.
  assert.match(build, /BASE: \$\{\{ github\.event\.pull_request\.base\.sha \}\}\n {8}run: node scripts\/changed-stories\.mjs --base "\$BASE" /);
  const catalog = block('catalog');
  assert.match(catalog, /shard: \$\{\{ fromJSON\(needs\.catalog-build\.outputs\.shards \|\| '\[1\]'\) \}\}\n/);
  assert.match(catalog, /--shard=\$\{\{ matrix\.shard \}\}\/\$\{\{ strategy\.job-total \}\} /);
  assert.match(catalog, /CATALOG_STORIES: \$\{\{ needs\.catalog-build\.outputs\.stories \}\}\n/);
  assert.match(block('changes'), /node scripts\/changed-stories\.mjs --base "\$BASE"\n/);
  assert.match(block('desktop-linux-launch'), /CATALOG_STORIES: \$\{\{ needs\.catalog-build\.outputs\.webview \}\}\n/);
  assert.match(block('unit'), /part: \[web, rest\]\n[\s\S]*--phase unit-\$\{\{ matrix\.part \}\}\n/);
  assert.match(build, /if-no-files-found: error/);
  assert.ok(build.indexOf('npm run build-storybook') < build.indexOf('actions/upload-artifact@'));
  for (const name of ['catalog', 'engines-smoke', 'engines', 'desktop-linux-launch']) {
    const job = block(name);
    assert.match(job, /needs: \[changes, catalog-build\]/, name);
    assert.match(job, /actions\/download-artifact@[0-9a-f]{40}\n {8}with:\n {10}name: storybook-static\n {10}path: packages\/web\/storybook-static\n/, name);
  }
  const launch = block('desktop-linux-launch');
  assert.ok(launch.indexOf('actions/download-artifact@') < launch.indexOf('npm run probe'));
  assert.ok(launch.indexOf('npm run probe') < launch.indexOf('npm run bundle'));
  assert.match(launch, /timeout-minutes:\s*30/);
  // The cache is saved after the last step, so the job must leave the target directory in place.
  assert.match(launch, /key: tauri-desktop-[^\n]*hashFiles\('apps\/desktop\/src-tauri\/Cargo\.lock'\)/);
  assert.doesNotMatch(launch, /rm -rf apps\/desktop\/src-tauri\/target/);
});

test('pull request CI stays within 20 hosted concurrent jobs, folds duplicates, and caches Playwright and Cargo', () => {
  const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const block = (name) => {
    const start = workflow.indexOf(`\n  ${name}:\n`);
    assert.notEqual(start, -1, `job ${name} not found`);
    const rest = workflow.slice(start + 1);
    const next = rest.slice(1).search(/\n {2}[a-z][a-z0-9-]*:\n/);
    return next === -1 ? rest : rest.slice(0, next + 1);
  };
  assert.equal(workflow.indexOf('\n  desktop-linux:\n'), -1, 'desktop-linux is folded into desktop-linux-launch');
  assert.equal(workflow.indexOf('\n  catalog-negative:\n'), -1, 'catalog-negative is folded into catalog shard 1');
  const runners = workflow.match(/^ {4}runs-on:.*$/gm) ?? [];
  assert.ok(runners.length > 0);
  for (const runner of runners) assert.equal(runner, '    runs-on: ubuntu-latest');
  const catalog = block('catalog');
  assert.match(catalog, /if: matrix\.shard == 1\n[\s\S]*?AXE_NEGATIVE=1 npx playwright test e2e\/negative-control\.spec\.ts[\s\S]*?button-name/);
  assert.match(catalog, /path: ~\/\.cache\/ms-playwright\n {10}key: playwright-chromium-\$\{\{ runner\.os \}\}-\$\{\{ hashFiles\('package-lock\.json'\) \}\}/);
  assert.match(block('desktop-linux-launch'), /restore-keys: \|\n {12}tauri-desktop-\$\{\{ runner\.os \}\}-\$\{\{ steps\.rust\.outputs\.version \}\}-/);
  assert.match(block('pack-tauri'), /restore-keys: \|\n {12}tauri-fixture-\$\{\{ runner\.os \}\}-\$\{\{ steps\.rust\.outputs\.version \}\}-/);
});

test('concurrency cancels superseded pull request runs and never a main push', () => {
  const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  assert.match(workflow, /\nconcurrency:\n {2}group: .*format\('pr-\{0\}', github\.event\.pull_request\.number\).*github\.run_id/);
  assert.match(workflow, /\n {2}cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}\n/);
});

test('native child failure preserves its exit code and never starts dependent steps', () => {
  const directory = mkdtempSync(join(tmpdir(), 'rice-gate-'));
  try {
    const marker = join(directory, 'marker');
    const first = join(directory, 'first.mjs');
    const second = join(directory, 'second.mjs');
    writeFileSync(first, `import { appendFileSync } from 'node:fs'; appendFileSync(${JSON.stringify(marker)}, 'first'); process.exit(37);\n`);
    writeFileSync(second, `import { appendFileSync } from 'node:fs'; appendFileSync(${JSON.stringify(marker)}, 'second');\n`);
    for (const script of [first, second]) assert.equal(spawnSync(process.execPath, ['--check', script]).status, 0);
    assert.equal(
      runGate(
        [
          ['node', [first]],
          ['node', [second]],
        ],
        { cwd: directory },
      ),
      37,
    );
    assert.equal(readFileSync(marker, 'utf8'), 'first');
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('outer Bash logging pipeline preserves the failing gate result', {
  skip: process.platform === 'win32',
}, () => {
  const directory = mkdtempSync(join(tmpdir(), 'rice-gate-pipe-'));
  try {
    const script = join(directory, 'gate-failure.mjs');
    const gateUrl = new URL('./gate.mjs', import.meta.url).href;
    const failure = join(directory, 'failure.mjs');
    const dependent = join(directory, 'dependent.mjs');
    writeFileSync(failure, 'console.log("owned-failure"); process.exit(23);\n');
    writeFileSync(dependent, 'console.log("dependent-started");\n');
    writeFileSync(
      script,
      `import { runGate } from ${JSON.stringify(gateUrl)}; process.exitCode = runGate([['node', [${JSON.stringify(failure)}]], ['node', [${JSON.stringify(dependent)}]]]);\n`,
    );
    for (const path of [script, failure, dependent]) assert.equal(spawnSync(process.execPath, ['--check', path]).status, 0);
    const payload = '"$@" 2>&1 | tee "$GATE_LOG"';
    assert.equal(spawnSync('bash', ['-n'], { input: payload, encoding: 'utf8' }).status, 0);
    const log = join(directory, 'gate.log');
    const result = spawnSync('bash', ['-o', 'pipefail', '-c', payload, 'gate-log', process.execPath, script], { env: { ...process.env, GATE_LOG: log }, encoding: 'utf8' });
    assert.equal(result.status, 23);
    const output = readFileSync(log, 'utf8');
    assert.match(output, /owned-failure/);
    assert.doesNotMatch(output, /dependent-started/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('Tauri binary inspection fails closed when the expected Release output is absent', () => {
  const directory = mkdtempSync(join(tmpdir(), 'rice-gate-binary-'));
  try {
    const script = new URL('./gate-tauri.mjs', import.meta.url);
    assert.equal(spawnSync(process.execPath, ['--check', script.pathname]).status, 0);
    const result = spawnSync(process.execPath, [script.pathname, '--check-binary'], {
      cwd: directory,
      env: { ...process.env, RICE_UI_PACK_DIR: directory },
      encoding: 'utf8',
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /Release binary is missing/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('npm children use the actual npm entry point without a platform shell wrapper', () => {
  const env = { npm_execpath: '/owned/npm-cli.js', PATH: '/owned/bin' };
  const calls = [];
  assert.equal(
    runGate([['npm', ['ci']]], {
      env,
      spawn: (...args) => {
        calls.push(args);
        return { status: 0 };
      },
    }),
    0,
  );
  assert.equal(calls[0][0], process.execPath);
  assert.deepEqual(calls[0][1], ['/owned/npm-cli.js', 'ci']);
  assert.equal(calls[0][2].env, env);
});

test('Bun parent preserves the native npm command instead of executing its binary with Node', {
  skip: spawnSync('bun', ['--version']).status !== 0,
}, () => {
  const directory = mkdtempSync(join(tmpdir(), 'rice-gate-bun-'));
  try {
    writeFileSync(join(directory, 'package.json'), JSON.stringify({ scripts: { ci: 'npm run gate', gate: 'node gate.mjs', version: 'npm --version' } }));
    writeFileSync(
      join(directory, 'gate.mjs'),
      `import { runGate } from ${JSON.stringify(new URL('./gate.mjs', import.meta.url).href)}; process.exitCode = runGate([['npm', ['--version']]]);\n`,
    );
    // Bun has to be the outermost parent: `npm run test:scripts` would hand its own npm down to the gate.
    const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^npm_/i.test(name)));
    // Asked through Bun in the same directory: a version manager can select another npm there than in this repository.
    const npm = spawnSync('bun', ['run', 'version'], { cwd: directory, env, encoding: 'utf8', timeout: 10000 });
    assert.equal(npm.status, 0);
    const result = spawnSync('bun', ['run', 'ci'], { cwd: directory, env, encoding: 'utf8', timeout: 10000 });
    assert.equal(result.error, undefined);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(result.stdout.split(/\r?\n/).includes(npm.stdout.trim()));
    assert.doesNotMatch(result.stderr, /SyntaxError/);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('spawn errors and signals fail closed', () => {
  assert.equal(
    runGate([['missing', []]], {
      spawn: () => ({ error: { code: 'ENOENT' } }),
    }),
    1,
  );
  assert.equal(
    runGate([['terminated', []]], {
      spawn: () => ({ status: null, signal: 'SIGTERM' }),
    }),
    1,
  );
});
