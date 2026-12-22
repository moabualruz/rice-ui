import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parse } from 'yaml';
import { shardCount } from './changed-stories.mjs';

// GitHub counts a skipped check as passed, and `required` is the only check that branch protection looks at.
const { jobs } = parse(readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8'));
const names = Object.keys(jobs).filter((name) => name !== 'required');
const filters = ['web', 'desktop', 'pack'];
const bash = (script, env, cwd) => spawnSync('bash', ['-c', script], { cwd, env: { ...process.env, ...env }, encoding: 'utf8' });

// What the condition of a job says for this event and selection.
const selected = (job, event, outputs) => {
  const condition = jobs[job].if;
  if (!condition) return true;
  const value = condition
    .replaceAll(/needs\.changes\.outputs\.(\w+) == 'true'/g, (_, name) => String(outputs[name] === 'true'))
    .replaceAll(/github\.event_name (==|!=) 'pull_request'/g, (_, operator) => String((event === 'pull_request') === (operator === '==')));
  assert.match(value, /^(true|false)( (&&|\|\|) (true|false))*$/, `${job}: ${condition}`);
  return value.split(' || ').some((part) => part.split(' && ').every((word) => word === 'true'));
};

test('the required job waits for every other job and always runs', () => {
  assert.equal(jobs.required.if, 'always()');
  assert.equal(jobs.required.steps[0].env.RESULTS, '${{ toJSON(needs) }}');
  assert.deepEqual([...jobs.required.needs].sort(), [...names].sort());
});

test('pull request peak concurrent hosted jobs stay within 20', () => {
  const allOn = Object.fromEntries(filters.map((name) => [name, 'true']));
  const prJobs = names.filter((job) => selected(job, 'pull_request', allOn));
  const predecessors = new Set(prJobs.flatMap((job) => [jobs[job].needs ?? []].flat()));
  const concurrent = prJobs.filter((job) => !predecessors.has(job));
  const size = (job) => {
    if (job === 'catalog') return shardCount({ all: true }, { entries: {} }, true);
    const matrix = jobs[job].strategy?.matrix;
    if (!matrix) return 1;
    if (Array.isArray(matrix.include)) return matrix.include.length;
    return Object.values(matrix).reduce((total, values) => total * (Array.isArray(values) ? values.length : 1), 1);
  };
  // Counts every PR job that is not a predecessor of another PR job (ci, unit, pack, pack-tauri, catalog, engines-smoke, desktop-linux-launch).
  const peak = concurrent.reduce((total, job) => total + size(job), 0);
  assert.ok(peak <= 20, `peak PR concurrency ${peak} (${concurrent.map((j) => `${j}:${size(j)}`).join(', ')}) exceeds 20`);
  assert.equal(peak, 20);
});

test('only the result that the selection asks for passes', () => {
  const passes = (event, results) => bash(jobs.required.steps[0].run, { GITHUB_EVENT_NAME: event, RESULTS: JSON.stringify(results) }).status === 0;
  for (const event of ['pull_request', 'push']) {
    for (const on of [[], ['web'], ['desktop'], ['pack'], filters]) {
      const outputs = Object.fromEntries(filters.map((name) => [name, String(on.includes(name))]));
      const good = Object.fromEntries(names.map((job) => [job, { result: selected(job, event, outputs) ? 'success' : 'skipped', outputs: {} }]));
      good.changes.outputs = outputs;
      const label = `${event} with ${on.join(', ') || 'nothing'}`;
      assert.ok(passes(event, good), label);
      for (const job of names) {
        for (const result of ['success', 'skipped', 'failure', 'cancelled']) {
          if (result !== good[job].result) assert.ok(!passes(event, { ...good, [job]: { ...good[job], result } }), `${label}: ${job} ${result}`);
        }
      }
      for (const name of filters) {
        const partial = { ...good, changes: { result: 'success', outputs: { ...outputs, [name]: '' } } };
        assert.ok(!passes(event, partial), `${label}: no output ${name}`);
      }
      assert.ok(!passes(event, { ...good, added: { result: 'skipped', outputs: {} } }), `${label}: unknown job`);
      assert.ok(!passes('schedule', good), `${label}: unknown event`);
    }
  }
});

test('a long list, a name that git would quote and a file that moved away all select their jobs', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'required-job-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], {
      cwd: root,
      encoding: 'utf8',
    }).trim();
  git('init', '-q');
  mkdirSync(join(root, 'scripts'));
  copyFileSync(new URL('./changed-stories.mjs', import.meta.url), join(root, 'scripts/changed-stories.mjs'));
  git('add', '-A');
  git('commit', '-q', '-m', 'base');
  const base = git('rev-parse', 'HEAD');
  mkdirSync(join(root, 'apps/desktop'), { recursive: true });
  mkdirSync(join(root, 'docs'));
  writeFileSync(join(root, 'apps/desktop/a'), '');
  for (let index = 0; index < 3000; index += 1) writeFileSync(join(root, `docs/${index}-${'x'.repeat(90)}`), '');
  git('add', '-A');
  git('commit', '-q', '-m', 'change');
  const step = jobs.changes.steps.find(({ id }) => id === 'paths');
  const output = join(root, '.git/output');
  const select = (since) => {
    writeFileSync(output, '');
    const run = bash(step.run, { BASE: since, GITHUB_SHA: 'HEAD', GITHUB_OUTPUT: output }, root);
    assert.equal(run.status, 0, run.stderr);
    return readFileSync(output, 'utf8');
  };
  assert.equal(select(base), 'web=false\ndesktop=true\npack=false\n');
  const listed = git('rev-parse', 'HEAD');
  mkdirSync(join(root, 'packages/web'), { recursive: true });
  writeFileSync(join(root, 'packages/web/a"b.ts'), 'a file that moves\n');
  git('add', '-A');
  git('commit', '-q', '-m', 'quote');
  assert.equal(select(listed), 'web=true\ndesktop=true\npack=true\n');
  const quoted = git('rev-parse', 'HEAD');
  git('mv', 'packages/web/a"b.ts', 'docs/moved.ts');
  git('commit', '-q', '-m', 'move');
  assert.equal(select(quoted), 'web=true\ndesktop=true\npack=true\n');
  assert.equal(select(''), 'web=true\ndesktop=true\npack=true\n');
  assert.equal(select('0'.repeat(40)), 'web=true\ndesktop=true\npack=true\n');
});
