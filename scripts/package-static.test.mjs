import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { staticCss, staticSource } from '../packages/tokens/src/static-css.ts';
import { localGit } from './static-git.mjs';

test('source export binds each complete site pair to clean HEAD', (t) => {
  const parent = realpathSync(mkdtempSync(join(tmpdir(), 'rice-pair-')));
  t.after(() => rmSync(parent, { recursive: true, force: true }));
  const cwd = join(parent, 'repo');
  const script = 'scripts/package-static.mjs';
  for (const path of [script, 'scripts/static-git.mjs', 'LICENSE', 'NOTICE', 'package.json', 'packages/tokens/package.json', 'packages/tokens/src']) {
    cpSync(join(import.meta.dirname, '..', path), join(cwd, path), { recursive: true });
  }
  const git = (...args) =>
    localGit(cwd, `--git-dir=${join(cwd, '.git')}`, `--work-tree=${cwd}`, ...args)
      .toString()
      .trim();
  git('init', '-q', '--template=', '--object-format=sha1');
  assert.equal(git('rev-parse', '--absolute-git-dir'), join(cwd, '.git'));
  assert.equal(git('rev-parse', '--show-toplevel'), cwd);
  git('add', '-f', '.');
  git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid', 'commit', '--no-gpg-sign', '-qm', 'fixture');
  const env = {
    PATH: process.env.PATH,
    GIT_DIR: join(parent, 'foreign.git'),
    GIT_WORK_TREE: parent,
    GIT_INDEX_FILE: join(parent, 'foreign.index'),
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'core.hooksPath',
    GIT_CONFIG_VALUE_0: join(parent, 'foreign-hooks'),
  };
  const run = (...args) => spawnSync(process.execPath, [script, ...args], { cwd, env, encoding: 'utf8' });
  const refuse = (reason, ...args) => {
    const result = run(...args);
    assert.equal(result.status, 1);
    assert.match(result.stderr, reason);
  };
  for (const [site, keys] of Object.entries({ docs: ['aurora', 'docs-aqua'], marketing: ['atlas', 'graphite'] })) {
    const output = join(parent, site);
    const dir = join(output, 'rice-ui');
    const result = run(site, output);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(readdirSync(output), ['rice-ui']);
    if (process.platform !== 'win32') assert.equal(statSync(output).mode & 0o077, 0);
    refuse(/EEXIST/, site, output);
    const again = run(site, `${output}-again`);
    assert.equal(again.status, 0, again.stderr);
    for (const name of readdirSync(dir)) assert.deepEqual(readFileSync(join(`${output}-again`, 'rice-ui', name)), readFileSync(join(dir, name)));
    const files = keys.map((key) => `${key}.static.css`);
    assert.deepEqual(readdirSync(dir).sort(), [...files, 'LICENSE', 'NOTICE', 'manifest.json'].sort());
    for (const name of ['LICENSE', 'NOTICE']) assert.deepEqual(readFileSync(join(dir, name)), readFileSync(join(cwd, name)));
    const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
    assert.equal(manifest.schemaVersion, 1);
    assert.equal(manifest.riceUiCommit, git('rev-parse', 'HEAD'));
    assert.deepEqual(Object.keys(manifest.skins), keys);
    for (const key of keys) {
      const file = `${key}.static.css`;
      const bytes = readFileSync(join(dir, file));
      assert.deepEqual(bytes, Buffer.from(staticCss(key)));
      const sha256 = createHash('sha256').update(bytes).digest('hex');
      assert.deepEqual(manifest.skins[key], { file, sha256, ...staticSource(key) });
    }
  }
  const empty = join(parent, 'empty');
  mkdirSync(empty);
  refuse(/EEXIST/, 'docs', empty);
  assert.deepEqual(readdirSync(empty), []);
  const bad = join(parent, 'bad');
  refuse(/usage:/, 'docs', bad, '--commit', '0'.repeat(40));
  refuse(/usage:/, 'atlas', bad);
  const cli = join(cwd, 'packages/tokens/src/cli.ts');
  appendFileSync(cli, `\nconst emit = main;\nmain = (args, log) => {\n  if (args[1] === 'docs-aqua') throw new Error('second sheet failed');\n  return emit(args, log);\n};\n`);
  git('add', 'packages/tokens/src/cli.ts');
  git('-c', 'user.name=Fixture', '-c', 'user.email=test@example.invalid', 'commit', '--no-gpg-sign', '-qm', 'inject failure');
  const failed = join(parent, 'failed');
  refuse(/second sheet failed/, 'docs', failed);
  assert.deepEqual(readdirSync(failed), []);
  appendFileSync(join(cwd, 'NOTICE'), 'changed');
  refuse(/Dirty Rice UI checkout/, 'docs', bad);
  git('update-index', '--assume-unchanged', 'NOTICE');
  refuse(/Producer mismatch: NOTICE/, 'docs', bad);
  assert.equal(existsSync(bad), false);
  assert.deepEqual(readdirSync(parent).sort(), ['docs', 'docs-again', 'empty', 'failed', 'marketing', 'marketing-again', 'repo']);
});
