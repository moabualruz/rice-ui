import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { setBinModes } from './bin-modes.mjs';

test('built bin files become executable, other files keep their mode', { skip: process.platform === 'win32' }, () => {
  const root = mkdtempSync(join(tmpdir(), 'bin-modes-'));
  try {
    const add = (name, manifest) => {
      mkdirSync(join(root, 'packages', name, 'dist'), { recursive: true });
      writeFileSync(join(root, 'packages', name, 'package.json'), JSON.stringify(manifest));
      for (const file of ['cli.js', 'index.js']) writeFileSync(join(root, 'packages', name, 'dist', file), '', { mode: 0o644 });
    };
    add('map', { bin: { tool: 'dist/cli.js' } });
    add('text', { bin: 'dist/cli.js' });
    add('none', {});
    assert.equal(setBinModes(root).length, 2);
    const mode = (name, file) => statSync(join(root, 'packages', name, 'dist', file)).mode & 0o777;
    assert.equal(mode('map', 'cli.js'), 0o755);
    assert.equal(mode('text', 'cli.js'), 0o755);
    assert.equal(mode('map', 'index.js'), 0o644);
    assert.equal(mode('none', 'cli.js'), 0o644);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('a bin file that was not built fails', () => {
  const root = mkdtempSync(join(tmpdir(), 'bin-modes-'));
  try {
    mkdirSync(join(root, 'packages', 'a'), { recursive: true });
    writeFileSync(join(root, 'packages', 'a', 'package.json'), JSON.stringify({ bin: { tool: 'dist/cli.js' } }));
    assert.throws(() => setBinModes(root), /ENOENT/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
