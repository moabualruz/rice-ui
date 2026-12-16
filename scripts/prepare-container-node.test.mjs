import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./prepare-container-node.sh', import.meta.url));
const repo = fileURLToPath(new URL('../', import.meta.url));
const version = readFileSync(new URL('../.node-version', import.meta.url), 'utf8').trim();
const nodeInstall = dirname(dirname(realpathSync(process.execPath)));

test('container bootstrap selects the approved preinstalled mise runtime before later job commands', { skip: process.platform === 'win32' }, () => {
  const directory = mkdtempSync(join(tmpdir(), 'rice-container-node-'));
  try {
    const miseRoot = join(directory, 'mise-node');
    mkdirSync(miseRoot);
    symlinkSync(nodeInstall, join(miseRoot, version));
    const output = join(directory, 'github-path');
    const result = spawnSync('bash', [script, '--container'], {
      cwd: repo,
      env: { ...process.env, RICE_UI_MISE_NODE_ROOT: miseRoot, GITHUB_PATH: output, npm_config_prefix: '/foreign/node' },
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const bin = join(miseRoot, version, 'bin');
    assert.equal(readFileSync(output, 'utf8'), `${bin}\n`);
    assert.match(result.stdout, /mise Node v24\.18\.0 and npm 11\.16\.0 verified/);
    const next = spawnSync('node', ['-p', 'process.execPath'], {
      env: { ...process.env, PATH: `${bin}${delimiter}${process.env.PATH}` },
      encoding: 'utf8',
    });
    assert.equal(next.status, 0, next.stderr);
    assert.equal(realpathSync(next.stdout.trim()), realpathSync(join(bin, 'node')));
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test('container bootstrap fails before Node or npm when the qualified mount or job output is absent', { skip: process.platform === 'win32' }, () => {
  const directory = mkdtempSync(join(tmpdir(), 'rice-container-node-refusal-'));
  try {
    const bin = join(directory, 'bin');
    const marker = join(directory, 'unqualified-runtime');
    mkdirSync(bin);
    for (const tool of ['node', 'npm']) writeFileSync(join(bin, tool), '#!/bin/sh\nprintf reached > "$RUNTIME_MARKER"\nexit 99\n', { mode: 0o755 });
    for (const [root, output] of [
      [join(directory, 'missing-mise-node'), join(directory, 'github-path')],
      ['', join(directory, 'github-path')],
      [dirname(nodeInstall), ''],
    ]) {
      const result = spawnSync('bash', [script, '--container'], {
        cwd: repo,
        env: { ...process.env, RICE_UI_MISE_NODE_ROOT: root, GITHUB_PATH: output, PATH: `${bin}${delimiter}${process.env.PATH}`, RUNTIME_MARKER: marker },
        encoding: 'utf8',
      });
      assert.notEqual(result.status, 0);
      assert.equal(existsSync(marker), false);
      if (output) assert.equal(existsSync(output), false);
    }
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});
