import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const scripts = dirname(fileURLToPath(import.meta.url));
const linux = process.platform === 'linux';
const displayAvailable = linux && spawnSync('bash', ['-c', 'command -v Xvfb >/dev/null || { command -v weston >/dev/null && command -v Xwayland >/dev/null; }']).status === 0;

function probeFixture(name, mode) {
  const root = mkdtempSync(join(tmpdir(), 'rice-ui-probe-custody-'));
  const work = join(root, 'work');
  for (const directory of ['scripts', 'packages/core/test', 'packages/web/storybook-static', 'bin', 'work']) mkdirSync(join(root, directory), { recursive: true });
  copyFileSync(join(scripts, name), join(root, 'scripts', name));
  copyFileSync(join(scripts, 'virtual-display.sh'), join(root, 'scripts/virtual-display.sh'));
  for (const page of ['probe.html', 'auth-probe.html']) writeFileSync(join(root, 'packages/web/storybook-static', page), 'owned public fixture');
  const server = `import { createServer } from 'node:http';
import { writeFileSync } from 'node:fs';
writeFileSync(process.env.WORK + '/stub-pid', String(process.pid));
if (process.env.FIXTURE_MODE === 'stub-exit') process.exit(71);
const server = createServer((req, res) => {
  if (req.url === '/report') console.log(process.env.PROBE_NAME === 'desktop-probe.sh' ? 'probe report: {"probe":"rice-ui-sse","ok":true} origin=fixture' : 'auth report: {"ok":true} origin=fixture');
  res.writeHead(204).end();
});
server.listen(Number(process.env.PORT), '127.0.0.1');
process.on('SIGTERM', () => { server.closeAllConnections(); server.close(); });
`;
  for (const stub of ['serve-live-stub.ts', 'serve-auth-report.ts']) writeFileSync(join(root, 'packages/core/test', stub), server);
  const app = join(root, 'app');
  writeFileSync(
    app,
    `#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
writeFileSync(process.env.WORK + '/app-pid', String(process.pid));
if (process.env.FIXTURE_MODE === 'app-exit') process.exit(7);
const target = new URL(process.env.RICE_UI_START_PATH, 'http://fixture.invalid');
await fetch(target.searchParams.get('stub') + '/report', { method: 'POST' });
setInterval(() => {}, 1000);
`,
  );
  chmodSync(app, 0o700);
  const portAllocator =
    'const n=require("node:net"); const f=require("node:fs"); const s=n.createServer(); s.listen(0,"127.0.0.1",()=>{f.writeFileSync(process.argv[1],String(s.address().port));s.close();});';
  const launcher = `set -euo pipefail
root=$1
export WORK="$root/work"
export PROBE_NAME=$2 FIXTURE_MODE=$3
# The native server selects an unused port before the unmodified caller starts.
mkdir "$root/port-owner"
node -e "$4" "$root/port-owner/value"
export PORT=$(cat "$root/port-owner/value")
exec bash "$root/scripts/$2"
`;
  for (const stub of ['serve-live-stub.ts', 'serve-auth-report.ts']) {
    const syntax = spawnSync(process.execPath, ['--check', join(root, 'packages/core/test', stub)], { encoding: 'utf8' });
    assert.equal(syntax.status, 0, syntax.stderr);
  }
  const appSyntax = spawnSync(process.execPath, ['--check', app], { encoding: 'utf8' });
  assert.equal(appSyntax.status, 0, appSyntax.stderr);
  assert.equal(spawnSync(process.execPath, ['--check'], { input: portAllocator }).status, 0);
  if (mode === 'inventory-error') {
    const ps = join(root, 'bin', 'ps');
    const nativePs = spawnSync('bash', ['-c', 'command -v ps'], { encoding: 'utf8' }).stdout.trim();
    writeFileSync(ps, `#!/usr/bin/env bash\nif [ "$1" = -eo ] && [ -e "$WORK/app-pid" ]; then exit 71; fi\nexec "${nativePs}" "$@"\n`);
    chmodSync(ps, 0o700);
    assert.equal(spawnSync('bash', ['-n', ps]).status, 0);
  }
  assert.equal(spawnSync('bash', ['-n'], { input: launcher }).status, 0);
  const result = spawnSync('bash', ['-c', launcher, 'probe-fixture', root, name, mode, portAllocator], {
    encoding: 'utf8',
    timeout: 25000,
    maxBuffer: 1024 * 1024,
    env: { ...process.env, MACOS: '0', BIN: app, TIMEOUT: '2', PATH: `${join(root, 'bin')}:${process.env.PATH}` },
  });
  let absence = true;
  for (const file of ['stub-pid', 'app-pid']) {
    const path = join(work, file);
    if (!existsSync(path)) continue;
    const pid = readFileSync(path, 'utf8');
    const stat = `/proc/${pid}/stat`;
    if (
      existsSync(stat) &&
      !readFileSync(stat, 'utf8')
        .replace(/^.*\) /, '')
        .startsWith('Z ')
    )
      absence = false;
  }
  for (const owner of readdirSync(work).filter((entry) => entry.startsWith('vd-owner-'))) {
    const ownership = join(work, owner, 'owner');
    if (!existsSync(ownership)) {
      absence = false;
      continue;
    }
    const pid = readFileSync(ownership, 'utf8').match(/^anchor=(\d+)$/m)?.[1];
    if (!pid || existsSync(`/proc/${pid}/stat`)) absence = false;
  }
  const appStarted = existsSync(join(work, 'app-pid'));
  if (absence && !result.error) rmSync(root, { recursive: true, force: true });
  else result.stderr += `\nRetained fixture: ${root}\n`;
  return { result, absence, appStarted };
}

for (const name of ['desktop-probe.sh', 'desktop-auth-probe.sh']) {
  for (const mode of ['stub-exit', 'success', 'app-exit', 'inventory-error']) {
    test(`${name}: ${mode} retains prerequisite and owner cleanup contracts`, { skip: !linux || (mode !== 'stub-exit' && !displayAvailable) }, (t) => {
      const { result, absence, appStarted } = probeFixture(name, mode);
      assert.ifError(result.error);
      assert.equal(absence, true, `${result.stdout}\n${result.stderr}`);
      assert.equal(appStarted, mode !== 'stub-exit', `${result.stdout}\n${result.stderr}`);
      assert.equal(result.status === 0, mode === 'success', `${result.stdout}\n${result.stderr}`);
      if (mode === 'inventory-error') assert.match(result.stdout, /leftover=1/);
      t.diagnostic(`${result.stdout.trim()}\nRecorded stub/app and anchor absence: ${absence}`);
    });
  }
}
