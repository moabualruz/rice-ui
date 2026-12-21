import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./pre-push-web.sh', import.meta.url));

test('a change that git cannot list stops the push, an empty change does not', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'pre-push-web-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...args], { cwd: root, encoding: 'utf8' }).trim();
  git('init', '-q');
  git('commit', '-q', '--allow-empty', '-m', 'base');
  git('update-ref', 'refs/remotes/origin/main', 'HEAD');
  const run = (path) => spawnSync('bash', [script], { cwd: root, env: { ...process.env, PATH: path }, encoding: 'utf8' });
  const clean = run(process.env.PATH);
  assert.equal(clean.status, 0, clean.stderr);
  assert.match(clean.stdout, /nothing changed/);
  const real = execFileSync('bash', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
  writeFileSync(join(root, 'git'), `#!/usr/bin/env bash\n[ "$1" != diff ] || exit 128\nexec '${real}' "$@"\n`);
  chmodSync(join(root, 'git'), 0o755);
  const broken = run(`${root}:${process.env.PATH}`);
  assert.notEqual(broken.status, 0);
  assert.doesNotMatch(broken.stdout, /nothing changed/);
});
