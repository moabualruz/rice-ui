import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('iPad driver preserves unknown cleanup after initial native inventory failure', { skip: process.platform === 'win32' }, () => {
  const temporary = mkdtempSync(join(tmpdir(), 'rice-ipad-driver-inventory-'));
  try {
    const fixture = join(temporary, 'fixture/apps/native-playground/.maestro');
    cpSync(join(root, 'apps/native-playground/.maestro/ipad-driver'), join(fixture, 'ipad-driver'), { recursive: true });
    cpSync(join(root, 'apps/native-playground/.maestro/build-ipad-driver.mjs'), join(fixture, 'build-ipad-driver.mjs'));
    const marker = join(temporary, 'child-finished.json');
    const preload = join(temporary, 'inject-inventory-failure.mjs');
    writeFileSync(
      preload,
      `import childProcess from 'node:child_process';
import { syncBuiltinESMExports } from 'node:module';
Object.defineProperty(process, 'platform', { value: 'darwin' });
const originalSpawn = childProcess.spawn;
const originalSpawnSync = childProcess.spawnSync;
let failedInventory = false;
childProcess.spawnSync = (command, args, options) => {
  if (command === '/bin/ps' && !failedInventory) {
    failedInventory = true;
    return { status: 1, stdout: '', stderr: 'injected inventory refusal' };
  }
  return originalSpawnSync(command, args, options);
};
childProcess.spawn = (command, args, options) => {
  if (command !== 'gtimeout') throw new Error('unexpected native command');
  return originalSpawn(process.execPath, ['-e', 'setTimeout(() => require("node:fs").writeFileSync(process.argv[1], JSON.stringify({ pid: process.pid, finishedAt: new Date().toISOString() })), 300)', ${JSON.stringify(marker)}], options);
};
syncBuiltinESMExports();
`,
    );
    const output = join(temporary, 'output');
    const result = spawnSync(process.execPath, ['--import', preload, join(fixture, 'build-ipad-driver.mjs'), output], { encoding: 'utf8', timeout: 10000 });
    assert.equal(result.error, undefined);
    assert.equal(result.status, 1);
    const record = JSON.parse(readFileSync(join(output, 'run.json'), 'utf8'));
    const child = JSON.parse(readFileSync(marker, 'utf8'));
    assert.equal(record.result, 'fail');
    assert.equal(record.cleanupVerified, false);
    assert.deepEqual(record.unverifiedNativePhases, ['download']);
    assert.equal(record.phases.length, 1);
    assert.equal(record.phases[0].observationFailure, 'native inventory refused');
    assert.equal(record.phases[0].result.code, 0);
    assert.ok(Date.parse(record.finishedAt) >= Date.parse(child.finishedAt));
    assert.throws(() => process.kill(child.pid, 0), { code: 'ESRCH' });
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
});
