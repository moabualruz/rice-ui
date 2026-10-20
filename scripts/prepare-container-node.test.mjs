import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('./prepare-container-node.sh', import.meta.url));
const nvm = process.env.NVM_DIR || join(homedir(), '.nvm');

test('container bootstrap selects the approved preinstalled NVM runtime before later job commands', { skip: process.platform === 'win32' }, () => {
  const directory = mkdtempSync(join(tmpdir(), 'rice-container-node-'));
  try {
    const output = join(directory, 'github-path');
    const result = spawnSync('bash', [script], {
      cwd: fileURLToPath(new URL('../', import.meta.url)),
      env: { ...process.env, NVM_DIR: nvm, GITHUB_PATH: output },
      encoding: 'utf8',
    });
    assert.equal(result.status, 0, result.stdout + result.stderr);
    const bin = join(nvm, 'versions/node/v24.18.0/bin');
    assert.equal(readFileSync(output, 'utf8'), `${bin}\n`);
    assert.match(result.stdout, /NVM node: .* v24\.18\.0/);
    assert.match(result.stdout, /NVM npm: .* 11\.16\.0/);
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
      [join(directory, 'missing-nvm'), join(directory, 'github-path')],
      ['', join(directory, 'github-path')],
      [nvm, ''],
    ]) {
      const result = spawnSync('bash', [script], {
        env: { ...process.env, NVM_DIR: root, GITHUB_PATH: output, PATH: `${bin}${delimiter}${process.env.PATH}`, RUNTIME_MARKER: marker },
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
