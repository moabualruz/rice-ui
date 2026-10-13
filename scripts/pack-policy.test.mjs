import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { phases } from './gate.mjs';

// Policy of ticket rice-ui-v1/06: no provenance anywhere, and the CI `pack` job on the pool never writes to a
// registry, never uploads an Actions artifact and holds no credential.
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SELF = 'scripts/pack-policy.test.mjs';
const tracked = spawnSync('git', ['ls-files', '-z'], { cwd: repo, encoding: 'utf8' })
  .stdout.split('\0')
  .filter((f) => f && f !== SELF && f !== 'package-lock.json' && !/\.(png|woff2|ico|icns|jpg)$/.test(f));

test('no provenance flag, attestation or OIDC publish setting exists in any tracked file', () => {
  assert.ok(tracked.length > 50, 'git ls-files returned too few files');
  const hits = [];
  for (const file of tracked) {
    let text;
    try {
      text = readFileSync(resolve(repo, file), 'utf8');
    } catch {
      continue;
    }
    for (const [i, line] of text.split('\n').entries()) {
      if (/--provenance|provenance:\s*true|id-token:\s*write|actions\/attest/.test(line)) hits.push(`${file}:${i + 1}: ${line.trim()}`);
    }
  }
  assert.deepEqual(hits, []);
});

function job(name) {
  const text = readFileSync(resolve(repo, '.github/workflows/ci.yml'), 'utf8');
  const start = text.indexOf(`\n  ${name}:\n`);
  assert.notEqual(start, -1, `job ${name} not found in ci.yml`);
  const rest = text.slice(start + 1);
  const next = rest.slice(1).search(/\n {2}[a-z][a-z0-9-]*:\n/);
  return next === -1 ? rest : rest.slice(0, next + 1);
}

test('the pack job runs on the pool and has no credential, no artifact upload and no registry write', () => {
  const block = job('pack');
  assert.match(block, /runs-on: \[self-hosted, linux, x64, generic\]/);
  assert.doesNotMatch(block, /upload-artifact/);
  assert.doesNotMatch(block, /NODE_AUTH_TOKEN|NPM_TOKEN|secrets\.|_authToken/);
  assert.match(block, /run: npm run gate -- --phase pack/);
  for (const script of ['scripts/pack-check.mjs', 'scripts/fixtures.mjs'])
    assert.ok(
      phases.pack.some(([command, args]) => command === 'node' && args.length === 1 && args[0] === script),
      `canonical pack phase must execute ${script}`,
    );
  const commands = phases.pack.map(([command, args]) => `${command} ${args.join(' ')}`);
  assert.doesNotMatch(commands.join('\n'), /NODE_AUTH_TOKEN|NPM_TOKEN|secrets\.|_authToken|upload-artifact/);
  for (const line of [...block.split('\n'), ...commands].filter((l) => /npm publish/.test(l))) assert.match(line, /--dry-run/, line);
});

test('the only npm publish in the packing script is a dry run', () => {
  const text = readFileSync(resolve(repo, 'scripts/pack-check.mjs'), 'utf8');
  for (const m of text.matchAll(/'publish'[^\n]*/g)) assert.match(m[0], /--dry-run/, m[0]);
});
