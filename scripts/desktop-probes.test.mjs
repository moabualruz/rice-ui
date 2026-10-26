import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as pause } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const scripts = dirname(fileURLToPath(import.meta.url));
const linux = process.platform === 'linux';
const displayAvailable = linux && spawnSync('bash', ['-c', 'command -v Xvfb >/dev/null || { command -v weston >/dev/null && command -v Xwayland >/dev/null; }']).status === 0;
const recordIdentity = `import { execFileSync } from 'node:child_process';
const role = process.env.FIXTURE_ROLE;
const birth = execFileSync('ps', ['-p', String(process.pid), '-o', 'lstart='], { encoding: 'utf8' }).trim();
writeFileSync(process.env.WORK + '/' + role + '-identity.json', JSON.stringify({ role, pid: process.pid, ppid: process.ppid, birth }));
writeFileSync(process.env.WORK + '/' + role + '-pid', String(process.pid));
`;

function ownedState(identity) {
  const result = spawnSync('ps', ['-p', String(identity.pid), '-o', 'lstart=,stat='], { encoding: 'utf8', timeout: 5000 });
  assert.ifError(result.error);
  if (result.status === 1 && !result.stdout.trim()) return false;
  assert.equal(result.status, 0, result.stderr);
  const fields = result.stdout.trim().split(/\s+/);
  const state = fields.pop();
  assert.equal(fields.join(' '), identity.birth.replace(/\s+/g, ' '), 'fixture PID birth changed; refusing a signal');
  return !state.startsWith('Z');
}

async function probeFixture(name, mode, macos = false) {
  const root = mkdtempSync(join(tmpdir(), 'rice-ui-probe-custody-'));
  const work = join(root, 'work');
  for (const directory of ['scripts', 'packages/core/test', 'packages/web/storybook-static', 'bin', 'work']) mkdirSync(join(root, directory), { recursive: true });
  copyFileSync(join(scripts, name), join(root, 'scripts', name));
  copyFileSync(join(scripts, 'virtual-display.sh'), join(root, 'scripts/virtual-display.sh'));
  for (const page of ['probe.html', 'auth-probe.html']) writeFileSync(join(root, 'packages/web/storybook-static', page), 'owned public fixture');
  const server = `import { createServer } from 'node:http';
import { writeFileSync } from 'node:fs';
${recordIdentity}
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
${recordIdentity}
if (process.env.FIXTURE_MODE === 'app-exit') process.exit(7);
if (process.env.FIXTURE_MODE.startsWith('mac-')) process.on('SIGTERM', () => {
  writeFileSync(process.env.WORK + '/app-term', 'received');
  if (process.env.FIXTURE_MODE === 'mac-term-delayed') setTimeout(() => process.exit(0), 350);
});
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
export FIXTURE_ROLE=stub
printf '%s\\n' "$$" > "$WORK/producer-pid"
birth=$(LC_ALL=C ps -p "$$" -o lstart=)
printf '{"role":"producer","pid":%s,"birth":"%s"}\\n' "$$" "$birth" > "$WORK/producer-identity.json"
# The native server selects an unused port before the unmodified caller starts.
mkdir "$root/port-owner"
node -e "$4" "$root/port-owner/value"
export PORT=$(cat "$root/port-owner/value")
# A reused WORK may still hold the previous run's wait FIFO.
if [ "$FIXTURE_MODE" = mac-stale-fifo ]; then mkfifo "$WORK/cleanup-wait"; fi
# A wait FIFO that can neither be removed nor made must fall back to polling, never leave the children unsignalled.
if [ "$FIXTURE_MODE" = mac-fifo-unavailable ]; then mkdir -p "$WORK/cleanup-wait/keep"; fi
if [ "$FIXTURE_MODE" = mac-original-failure ]; then
  exec bash -c '. "$1"; exit 73' probe-original-failure "$root/scripts/$2"
fi
exec bash "$root/scripts/$2"
`;
  // The app has its own role, while the stub inherits the launcher's role.
  const appSource = readFileSync(app, 'utf8').replace('const role = process.env.FIXTURE_ROLE;', "const role = 'app';");
  writeFileSync(app, appSource);
  for (const stub of ['serve-live-stub.ts', 'serve-auth-report.ts']) {
    const syntax = spawnSync(process.execPath, ['--check', join(root, 'packages/core/test', stub)], { encoding: 'utf8' });
    assert.equal(syntax.status, 0, syntax.stderr);
  }
  const appSyntax = spawnSync(process.execPath, ['--check', app], { encoding: 'utf8' });
  assert.equal(appSyntax.status, 0, appSyntax.stderr);
  assert.equal(spawnSync(process.execPath, ['--check'], { input: portAllocator }).status, 0);
  if (mode === 'inventory-error' || mode.endsWith('-failure')) {
    const ps = join(root, 'bin', 'ps');
    const nativePs = spawnSync('bash', ['-c', 'command -v ps'], { encoding: 'utf8' }).stdout.trim();
    writeFileSync(ps, `#!/usr/bin/env bash\nif { [ "$1" = -eo ] && [ -e "$WORK/app-pid" ]; } || [ -e "$WORK/app-term" ]; then exit 71; fi\nexec "${nativePs}" "$@"\n`);
    chmodSync(ps, 0o700);
    assert.equal(spawnSync('bash', ['-n', ps]).status, 0);
  }
  assert.equal(spawnSync('bash', ['-n'], { input: launcher }).status, 0);
  const result = spawnSync('bash', ['-c', launcher, 'probe-fixture', root, name, mode, portAllocator], {
    encoding: 'utf8',
    timeout: 30000,
    killSignal: 'SIGKILL',
    maxBuffer: 1024 * 1024,
    env: { ...process.env, MACOS: macos ? '1' : '0', BIN: app, TIMEOUT: '5', PROBE_CLEANUP_GRACE_SECONDS: '1', PATH: `${join(root, 'bin')}:${process.env.PATH}` },
  });
  let absence = true;
  const identities = [];
  const producer = Number(readFileSync(join(work, 'producer-pid'), 'utf8').trim());
  const producerIdentity = JSON.parse(readFileSync(join(work, 'producer-identity.json'), 'utf8'));
  assert.equal(producerIdentity.pid, producer);
  assert.equal(producerIdentity.role, 'producer');
  for (const role of ['stub', 'app']) {
    const path = join(work, `${role}-identity.json`);
    if (!existsSync(path)) continue;
    const identity = JSON.parse(readFileSync(path, 'utf8'));
    assert.equal(identity.role, role);
    if (macos) assert.equal(identity.ppid, producer);
    identities.push(identity);
  }
  const live = identities.filter(ownedState);
  absence = live.length === 0;
  // Failed cleanup is observable first; the fixture then reaps only its recorded children.
  for (const identity of live) {
    if (ownedState(identity)) process.kill(identity.pid, 'SIGKILL');
  }
  const deadline = Date.now() + 5000;
  while (identities.some(ownedState) && Date.now() < deadline) await pause(50);
  assert.equal(identities.some(ownedState), false, `owned fixture processes survived: ${root}`);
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
  const termReceived = existsSync(join(work, 'app-term'));
  const proof = {
    mode,
    producer: { ...producerIdentity, status: result.status, signal: result.signal, timedOut: result.error?.code === 'ETIMEDOUT' },
    identities,
    absenceAtProducerExit: absence,
    termReceived,
    terminalFixtureCleanup: true,
  };
  if (absence && !result.error) rmSync(root, { recursive: true, force: true });
  else result.stderr += `\nRetained fixture: ${root}\n`;
  return { result, absence, appStarted, termReceived, proof };
}

for (const name of ['desktop-probe.sh', 'desktop-auth-probe.sh']) {
  for (const mode of ['stub-exit', 'success', 'app-exit', 'inventory-error']) {
    test(`${name}: ${mode} retains prerequisite and owner cleanup contracts`, { skip: !linux || (mode !== 'stub-exit' && !displayAvailable) }, async (t) => {
      const { result, absence, appStarted } = await probeFixture(name, mode);
      assert.ifError(result.error);
      assert.equal(absence, true, `${result.stdout}\n${result.stderr}`);
      assert.equal(appStarted, mode !== 'stub-exit', `${result.stdout}\n${result.stderr}`);
      assert.equal(result.status === 0, mode === 'success', `${result.stdout}\n${result.stderr}`);
      if (mode === 'inventory-error') assert.match(result.stdout, /leftover=1/);
      t.diagnostic(`${result.stdout.trim()}\nRecorded stub/app and anchor absence: ${absence}`);
    });
  }
}

for (const mode of ['mac-term-delayed', 'mac-term-ignored', 'mac-stale-fifo', 'mac-fifo-unavailable', 'mac-original-failure', 'mac-cleanup-failure', 'success']) {
  test(`desktop-probe.sh: MACOS=1 ${mode} bounds owned child shutdown`, { skip: process.platform === 'win32' }, async (t) => {
    const { result, absence, appStarted, termReceived, proof } = await probeFixture('desktop-probe.sh', mode, true);
    t.diagnostic(JSON.stringify(proof));
    assert.ifError(result.error);
    assert.equal(appStarted, true);
    assert.equal(result.status, mode === 'mac-original-failure' ? 73 : mode === 'mac-cleanup-failure' ? 1 : 0, `${result.stdout}\n${result.stderr}`);
    if (mode.endsWith('-failure')) {
      assert.equal(termReceived, true);
      assert.equal(absence, false, 'refused ownership inventory must not authorize a later signal');
      assert.match(result.stdout, /cleanup failed/);
    } else {
      assert.equal(absence, true, `${result.stdout}\n${result.stderr}`);
      if (mode.startsWith('mac-')) assert.equal(termReceived, true);
      if (mode === 'mac-term-ignored') assert.match(result.stdout, /owned role=app pid=\d+ exited=137/);
      if (mode === 'mac-fifo-unavailable') assert.match(result.stdout, /cleanup: wait FIFO unavailable, polling/);
    }
  });
}
