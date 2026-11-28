import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { GENERATED_INPUTS, LOCAL_TOOLS, withCargoPath } from './readiness.mjs';

const repository = dirname(dirname(fileURLToPath(import.meta.url)));
const script = join(repository, 'scripts/readiness.mjs');
const hook = join(repository, '.githooks/pre-push');
const fixtureOnly = { skip: process.platform === 'win32' };

function fixture(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'rice-ui-readiness-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'private root with spaces');
  const bin = join(root, 'fixture-bin');
  const trace = join(base, 'trace');
  for (const directory of [bin, join(root, 'scripts'), join(root, '.githooks'), join(root, '.agent-dry'), join(root, 'node_modules/.bin')])
    mkdirSync(directory, { recursive: true });
  const executable = (file, body) => {
    writeFileSync(file, body);
    chmodSync(file, 0o755);
  };
  symlinkSync(process.execPath, join(bin, 'node'));
  executable(join(bin, 'mise'), '#!/bin/sh\nprintf "%s\\n" "$READINESS_MISE_NODE"\n');
  executable(
    join(bin, 'npm'),
    `#!/bin/sh
printf 'npm %s\n' "$*" >> "$READINESS_TRACE"
case "$*" in
  --version) printf '%s\n' "$READINESS_NPM_VERSION" ;;
  'run gate')
    printf 'git-env %s\\n' "\${GIT_DIR-unset}|\${GIT_WORK_TREE-unset}|\${GIT_INDEX_FILE-unset}|\${GIT_COMMON_DIR-unset}|\${GIT_PREFIX-unset}" >> "$READINESS_TRACE"
    exit 17 ;;
  *) printf 'private-output-must-not-leak\n' >&2; exit 91 ;;
esac
`,
  );
  executable(
    join(bin, 'git'),
    `#!/bin/sh
printf 'git %s\n' "$*" >> "$READINESS_TRACE"
case "$*" in
  'rev-parse --local-env-vars') printf '%s\n' GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_COMMON_DIR GIT_PREFIX ;;
  'rev-parse --show-toplevel') printf '%s\n' "$READINESS_GIT_ROOT" ;;
  'config --get core.hooksPath') printf '%s\n' '.githooks' ;;
  'config --local --get rice.canonicalGateRoot')
    [ -z "$READINESS_CANONICAL_LOOKUP_STATUS" ] || exit "$READINESS_CANONICAL_LOOKUP_STATUS"
    [ -n "$READINESS_CANONICAL_ROOT" ] || exit 1
    printf '%s\n' "$READINESS_CANONICAL_ROOT" ;;
  'submodule status --recursive') printf '%s' "$READINESS_SUBMODULES" ;;
  *) printf 'private-output-must-not-leak\n' >&2; exit 92 ;;
esac
`,
  );
  for (const command of ['bash', 'cargo', 'rustc']) executable(join(bin, command), '#!/bin/sh\nexit 94\n');
  for (const tool of LOCAL_TOOLS) executable(join(root, 'node_modules/.bin', tool), '#!/bin/sh\nexit 95\n');
  for (const [relative] of GENERATED_INPUTS) {
    mkdirSync(dirname(join(root, relative)), { recursive: true });
    writeFileSync(join(root, relative), 'owned generated input\n');
  }
  copyFileSync(script, join(root, 'scripts/readiness.mjs'));
  copyFileSync(hook, join(root, '.githooks/pre-push'));
  executable(
    join(root, 'scripts/git-canonical-gate'),
    '#!/bin/sh\nprintf "canonical gate %s\\n" "$READINESS_CANONICAL_ROOT" >> "$READINESS_TRACE"\nprintf "git-env %s\\n" "${GIT_DIR-unset}|${GIT_WORK_TREE-unset}|${GIT_INDEX_FILE-unset}|${GIT_COMMON_DIR-unset}|${GIT_PREFIX-unset}" >> "$READINESS_TRACE"\nexit "$READINESS_CANONICAL_EXIT"\n',
  );
  executable(join(root, 'scripts/gate.mjs'), "import { appendFileSync } from 'node:fs'; appendFileSync(process.env.READINESS_TRACE, 'nested-gate');\n");
  assert.equal(spawnSync(process.execPath, ['--check', join(root, 'scripts/gate.mjs')]).status, 0);
  for (const command of ['npm', 'git']) assert.equal(spawnSync('/bin/bash', ['-n', join(bin, command)]).status, 0);
  const pkg = JSON.parse(readFileSync(join(repository, 'package.json'), 'utf8'));
  writeFileSync(join(root, 'package.json'), JSON.stringify(pkg));
  copyFileSync(join(repository, '.node-version'), join(root, '.node-version'));
  const lock = { lockfileVersion: 3, packages: { '': { name: pkg.name }, 'packages/core': { name: '@moabualruz/rice-ui-core' } } };
  mkdirSync(join(root, 'packages/core'), { recursive: true });
  writeFileSync(join(root, 'packages/core/package.json'), JSON.stringify({ name: '@moabualruz/rice-ui-core' }));
  writeFileSync(join(root, 'package-lock.json'), JSON.stringify(lock));
  const vendor = '#!/bin/sh\nexit 0\n';
  executable(join(root, 'scripts/check-no-dashes.sh'), vendor);
  writeFileSync(
    join(root, '.agent-dry/vendor.json'),
    JSON.stringify({ files: [{ path: 'scripts/check-no-dashes.sh', sha256: createHash('sha256').update(vendor).digest('hex') }] }),
  );
  const env = {
    ...process.env,
    PATH: bin,
    READINESS_TRACE: trace,
    READINESS_MISE_NODE: dirname(dirname(process.execPath)),
    READINESS_GIT_ROOT: root,
    READINESS_NPM_VERSION: pkg.packageManager.split('@')[1],
    READINESS_SUBMODULES: '',
    READINESS_CANONICAL_ROOT: '',
    READINESS_CANONICAL_LOOKUP_STATUS: '',
    READINESS_CANONICAL_EXIT: '23',
  };
  const run = (extra = {}) => spawnSync(process.execPath, [join(root, 'scripts/readiness.mjs')], { cwd: root, env: { ...env, ...extra }, encoding: 'utf8', timeout: 10000 });
  const commands = () => (existsSync(trace) ? readFileSync(trace, 'utf8') : '');
  return { base, root, bin, env, run, commands };
}

function refused(result, fixture, expected) {
  assert.ifError(result.error);
  assert.equal(result.status, 1, result.stdout);
  assert.match(result.stderr, expected);
  assert.equal(`${result.stdout}${result.stderr}`.includes(fixture.root), false);
  assert.equal(`${result.stdout}${result.stderr}`.includes('private-output-must-not-leak'), false);
  assert.doesNotMatch(fixture.commands(), /npm (ci|install|run gate)|nested-gate|canonical gate/);
}

test('readiness finds cargo and rustc in ~/.cargo/bin as the gate does, and still refuses when they are nowhere', fixtureOnly, (t) => {
  const owned = fixture(t);
  const home = join(owned.base, 'home');
  const cargoBin = join(home, '.cargo', 'bin');
  mkdirSync(cargoBin, { recursive: true });
  for (const command of ['cargo', 'rustc']) renameSync(join(owned.bin, command), join(cargoBin, command));
  const result = owned.run({ HOME: home });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /readiness: ready/);
  const nowhere = owned.run({ HOME: join(owned.base, 'empty-home') });
  assert.equal(nowhere.status, 1);
  assert.match(nowhere.stderr, /cargo executable unavailable/);
});

test('readiness accepts an owned private checkout using only readonly native probes', fixtureOnly, (t) => {
  const owned = fixture(t);
  const result = owned.run();
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /readiness: ready/);
  assert.doesNotMatch(owned.commands(), /npm (ci|install|run gate)|nested-gate/);
  assert.equal(`${result.stdout}${result.stderr}`.includes(owned.root), false);
});

test('readiness refuses a nonexecutable required pre-push hook without changing its mode', fixtureOnly, (t) => {
  const owned = fixture(t);
  chmodSync(join(owned.root, '.githooks/pre-push'), 0o644);
  refused(owned.run(), owned, /pre-push.*chmod \+x \.githooks\/pre-push/);
  refused(owned.run(), owned, /pre-push.*chmod \+x \.githooks\/pre-push/);
});

test('readiness refuses missing PATH tools and never bootstraps them', fixtureOnly, (t) => {
  const owned = fixture(t);
  rmSync(join(owned.bin, 'npm'));
  refused(owned.run(), owned, /npm.*mise Node/);
});

test('readiness refuses Node outside the installation selected by mise', fixtureOnly, (t) => {
  const owned = fixture(t);
  refused(owned.run({ READINESS_MISE_NODE: owned.root }), owned, /mise Node does not match/);
});

test('readiness refuses an incompatible npm version without printing native output', fixtureOnly, (t) => {
  const owned = fixture(t);
  refused(owned.run({ READINESS_NPM_VERSION: '12.0.0 private-output-must-not-leak' }), owned, /npm.*npm@11\.16\.0/);
});

test('readiness binds the actual checkout root rather than the caller or a private foreign root', fixtureOnly, (t) => {
  const owned = fixture(t);
  refused(owned.run({ READINESS_GIT_ROOT: owned.base }), owned, /owning Git checkout/);
});

test('readiness refuses unmaterialized submodules without running an update', fixtureOnly, (t) => {
  const owned = fixture(t);
  refused(owned.run({ READINESS_SUBMODULES: '-abc private-output-must-not-leak\n' }), owned, /submodules.*submodule update/);
});

test('readiness refuses absent or foreign dependency roots without following or changing them', fixtureOnly, (t) => {
  const owned = fixture(t);
  const original = join(owned.base, 'original-modules');
  renameSync(join(owned.root, 'node_modules'), original);
  refused(owned.run(), owned, /node_modules.*npm ci/);
  symlinkSync(original, join(owned.root, 'node_modules'));
  refused(owned.run(), owned, /node_modules.*npm ci/);
  assert.equal(existsSync(join(original, '.bin/tsc')), true);
});

for (const tool of LOCAL_TOOLS) {
  test(`readiness reports missing local ${tool} without executing another tool`, fixtureOnly, (t) => {
    const owned = fixture(t);
    rmSync(join(owned.root, 'node_modules/.bin', tool));
    refused(owned.run(), owned, new RegExp(`${tool}.*npm ci`));
  });
}

for (const [relative, repair] of GENERATED_INPUTS) {
  test(`readiness reports missing ${relative} with its native generator`, fixtureOnly, (t) => {
    const owned = fixture(t);
    rmSync(join(owned.root, relative));
    const result = owned.run();
    refused(result, owned, /generated input/);
    assert.equal(result.stderr.includes(repair), true);
  });
}

test('readiness detects missing workspace and changed vendored bootstrap bytes', fixtureOnly, (t) => {
  const owned = fixture(t);
  rmSync(join(owned.root, 'packages/core/package.json'));
  writeFileSync(join(owned.root, 'scripts/check-no-dashes.sh'), 'changed helper\n');
  const result = owned.run();
  refused(result, owned, /workspace.*git submodule|workspace.*checkout/);
  assert.match(result.stderr, /vendored.*agent-dry vendor/);
});

test('pre-push runs readiness first, stops on failure, and preserves the canonical gate result', fixtureOnly, (t) => {
  const owned = fixture(t);
  const invoke = (version) =>
    spawnSync('/bin/bash', [join(owned.root, '.githooks/pre-push')], {
      cwd: owned.root,
      env: {
        ...owned.env,
        READINESS_NPM_VERSION: version,
        GIT_DIR: 'leaked-dir',
        GIT_WORK_TREE: 'leaked-worktree',
        GIT_INDEX_FILE: 'leaked-index',
        GIT_COMMON_DIR: 'leaked-common',
        GIT_PREFIX: 'leaked-prefix',
      },
      encoding: 'utf8',
      timeout: 10000,
    });
  refused(invoke('12.0.0'), owned, /npm/);
  writeFileSync(join(owned.base, 'trace'), '');
  const result = invoke(owned.env.READINESS_NPM_VERSION);
  assert.ifError(result.error);
  assert.equal(result.status, 17);
  const commands = owned.commands();
  assert.match(commands, /npm --version/);
  assert.equal(commands.indexOf('npm --version') < commands.indexOf('npm run gate'), true);
  assert.match(commands, /npm run gate/);
  assert.match(commands, /git rev-parse --local-env-vars/);
  assert.ok(commands.includes('git-env unset|unset|unset|unset|unset'));
  assert.doesNotMatch(commands, /npm (ci|install)|nested-gate/);
});

test('configured canonical hook runs readiness first and propagates the adapter result without the npm fallback', fixtureOnly, (t) => {
  const owned = fixture(t);
  const invoke = (extra = {}) =>
    spawnSync('/bin/bash', [join(owned.root, '.githooks/pre-push')], {
      cwd: owned.root,
      env: { ...owned.env, READINESS_CANONICAL_ROOT: join(owned.base, 'qualified producer'), ...extra },
      encoding: 'utf8',
      timeout: 10000,
    });
  refused(invoke({ READINESS_NPM_VERSION: '12.0.0' }), owned, /npm/);
  writeFileSync(join(owned.base, 'trace'), '');
  const configured = invoke();
  assert.ifError(configured.error);
  assert.equal(configured.status, 23);
  const commands = owned.commands();
  assert.equal(commands.indexOf('npm --version') < commands.indexOf('canonical gate '), true);
  assert.equal((commands.match(/canonical gate /g) ?? []).length, 1);
  assert.match(commands, /git rev-parse --local-env-vars/);
  assert.ok(commands.includes('git-env unset|unset|unset|unset|unset'));
  assert.doesNotMatch(commands, /npm (ci|install|run gate)|nested-gate/);
  writeFileSync(join(owned.base, 'trace'), '');
  const lookupFailure = invoke({ READINESS_CANONICAL_LOOKUP_STATUS: '2' });
  assert.ifError(lookupFailure.error);
  assert.equal(lookupFailure.status, 2);
  assert.match(lookupFailure.stderr, /configuration lookup failed/);
  assert.doesNotMatch(owned.commands(), /canonical gate|npm (ci|install|run gate)|nested-gate/);
});

test('an empty HOME falls back to the user home, never to a relative .cargo/bin entry', () => {
  const path = withCargoPath({ HOME: '', PATH: '/usr/bin' }).PATH;
  assert.equal(path.startsWith(`${join(homedir(), '.cargo', 'bin')}${delimiter}`), true);
});
