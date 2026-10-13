import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { access, mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { basename, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { reportServer, unlistedFixtureProxy } from './family-client-report.mjs';

export const FIXTURE_TARGET = '8a2eee1f8da8fcf20c9689deab0dade7b7788a49';
const ORIGINS = ['tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost'];
const NATIVE_DEVICES = { ios: 'A4643D56-C12B-4181-9E15-E7A08DA42C47', android: 'emulator-5558' };
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
export function validateRunOptions({ platform, device, timeoutMs, command, args }) {
  assert.equal(['ios', 'android', 'macos', 'linux'].includes(platform), true);
  assert.equal(Number.isInteger(timeoutMs) && timeoutMs >= 10_000 && timeoutMs <= 600_000, true);
  assert.equal(typeof command === 'string' && command.length > 0, true);
  if (platform in NATIVE_DEVICES) {
    assert.equal(device, NATIVE_DEVICES[platform]);
    assert.equal(basename(command), 'maestro');
    assert.deepEqual(args.slice(0, 3), ['--device', device, 'test']);
  }
}
async function availablePort(port) {
  const server = createServer();
  server.listen(port, '127.0.0.1');
  await once(server, 'listening');
  await new Promise((resolveClose, reject) => server.close((error) => (error ? reject(error) : resolveClose())));
}
function identify(child, role) {
  console.info(
    JSON.stringify({
      event: 'family-client-owned-process',
      role,
      pid: child.pid,
      birth: execFileSync('ps', ['-p', String(child.pid), '-o', 'lstart='], { encoding: 'utf8' }).trim(),
    }),
  );
}
async function stop(child, group = false) {
  if (!child) return;
  const signal = (name) => {
    try {
      process.kill(group ? -child.pid : child.pid, name);
    } catch (error) {
      if (error.code !== 'ESRCH') throw error;
    }
  };
  if (child.exitCode === null && child.signalCode === null) {
    const exited = once(child, 'close');
    signal('SIGTERM');
    const timer = setTimeout(() => signal('SIGKILL'), 5000);
    try {
      await exited;
    } finally {
      clearTimeout(timer);
    }
  } else if (group) signal('SIGTERM');
  if (group) {
    const alive = () =>
      execFileSync('ps', ['-axo', 'pgid=,stat='], { encoding: 'utf8' })
        .split('\n')
        .some((line) => {
          const [pgid, state] = line.trim().split(/\s+/);
          return Number(pgid) === child.pid && !state.startsWith('Z');
        });
    const deadline = Date.now() + 5000;
    while (alive() && Date.now() < deadline) await new Promise((resolvePause) => setTimeout(resolvePause, 200));
    if (alive()) {
      signal('SIGKILL');
      const killedDeadline = Date.now() + 2000;
      while (alive() && Date.now() < killedDeadline) await new Promise((resolvePause) => setTimeout(resolvePause, 100));
    }
    assert.equal(alive(), false, 'owned-driver-group-survived');
  }
}
async function fixture(binary, source, token, port, origins) {
  const child = spawn(binary, ['serve', '--client-probe', '--listen', `127.0.0.1:${port}`, ...origins.flatMap((origin) => ['--probe-origin', origin])], {
    cwd: source,
    stdio: ['pipe', 'pipe', 'ignore'],
  });
  child.stdin.on('error', () => {});
  const lines = createInterface({ input: child.stdout });
  const ready = once(lines, 'line', { signal: AbortSignal.timeout(10_000) });
  try {
    await once(child, 'spawn');
    identify(child, port === 8798 ? 'allowlisted-fixture' : 'unlisted-fixture');
    child.stdin.end(token);
    const [url] = await Promise.race([
      ready,
      once(child, 'close').then(() => {
        throw new Error('fixture-exited-before-ready');
      }),
    ]);
    assert.equal(url, `http://127.0.0.1:${port}`);
    return child;
  } catch {
    await stop(child);
    throw new Error('fixture-start-failed');
  } finally {
    lines.close();
  }
}
export function awaitDriverReport(reports, driver, timeoutMs, platform) {
  return new Promise((resolveReport, reject) => {
    let report;
    let finished = false;
    const requireExit = platform in NATIVE_DEVICES;
    const cleanup = () => {
      clearTimeout(timer);
      reports.off('report-retained', onReport);
      driver.off('close', onClose);
      driver.off('error', onError);
    };
    const fail = (code) => {
      cleanup();
      reject(new Error(code));
    };
    const complete = () => {
      if (report && (!requireExit || finished)) {
        cleanup();
        resolveReport(report);
      }
    };
    const onReport = (value) => {
      if (value.platform !== platform || value.ok !== true) return fail('driver-report-failed');
      report = value;
      complete();
    };
    const onClose = (code) => {
      finished = true;
      if (code !== 0 || !report) return fail('driver-exited-without-success');
      complete();
    };
    const onError = () => fail('driver-start-failed');
    const timer = setTimeout(() => fail('driver-deadline'), timeoutMs);
    reports.on('report-retained', onReport);
    driver.on('close', onClose);
    driver.on('error', onError);
  });
}

export async function runFamilyClient({ contracts, outDir, platform, device, timeoutMs, command, args }) {
  validateRunOptions({ platform, device, timeoutMs, command, args });
  assert.equal((await stat(outDir)).isDirectory(), true);
  assert.equal(execFileSync('git', ['-C', contracts, 'rev-parse', `${FIXTURE_TARGET}^{commit}`], { encoding: 'utf8' }).trim(), FIXTURE_TARGET);
  const reportPath = join(outDir, `${platform}.json`);
  await assert.rejects(access(reportPath), { code: 'ENOENT' });
  for (const port of [8798, 8799, 18798, 18899]) await availablePort(port);
  const source = join(outDir, 'fixture-source');
  const goTmp = join(outDir, 'go-tmp');
  await mkdir(source);
  await mkdir(goTmp);
  const archive = execFileSync('git', ['-C', contracts, 'archive', '--format=tar', FIXTURE_TARGET], { maxBuffer: 64 * 1024 * 1024 });
  execFileSync('tar', ['-xf', '-', '-C', source], { input: archive, stdio: ['pipe', 'ignore', 'pipe'] });
  const input = await readFile(join(source, 'tools/clientprobe/browser.spec.mjs'), 'utf8');
  const token = input.match(/^const token = "([^"\r\n]+)";$/m)?.[1];
  assert.equal(typeof token, 'string');
  const binary = join(outDir, 'apiproduct');
  execFileSync('go', ['build', '-trimpath', '-o', binary, './tools/apiproduct'], {
    cwd: source,
    env: { ...process.env, CGO_ENABLED: '0', GOTMPDIR: goTmp },
    timeout: 120_000,
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  const operation = {
    schema: 'rice-ui-family-client-operation/v1',
    fixtureTarget: FIXTURE_TARGET,
    fixtureArchiveSha256: hash(archive),
    fixtureBinarySha256: hash(await readFile(binary)),
    platform,
    device,
    driverExit: null,
    phase: 'fixtures',
    cleanup: false,
    ok: false,
  };
  let allowed;
  let denied;
  let unlisted;
  let reports;
  let driver;
  let driverOutput = '';
  const retainOutput = (bytes) => {
    if (driverOutput.length < 131072) driverOutput += bytes.toString('utf8').slice(0, 131072 - driverOutput.length);
  };
  try {
    allowed = await fixture(binary, source, token, 8798, ORIGINS);
    denied = await fixture(binary, source, token, 18899, []);
    unlisted = unlistedFixtureProxy('http://127.0.0.1:18899');
    unlisted.server.listen(8799, '127.0.0.1');
    await once(unlisted.server, 'listening');
    reports = reportServer({ token, fixtureSha: FIXTURE_TARGET, outDir, origins: ORIGINS, targetIds: NATIVE_DEVICES, unlisted });
    reports.listen(18798, '127.0.0.1');
    await once(reports, 'listening');
    operation.phase = 'driver';
    driver = spawn(command, args, {
      cwd: resolve(fileURLToPath(new URL('..', import.meta.url))),
      env: { ...process.env, RICE_UI_START_PATH: 'family-client.html' },
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    driver.stdout.on('data', retainOutput);
    driver.stderr.on('data', retainOutput);
    const reported = awaitDriverReport(reports, driver, timeoutMs, platform);
    reported.catch(() => {});
    await once(driver, 'spawn');
    identify(driver, 'driver');
    await reported;
    operation.driverExit = driver.exitCode;
    operation.phase = 'complete';
    operation.ok = true;
  } catch {
    operation.ok = false;
  } finally {
    let cleaned = true;
    for (const close of [
      () => stop(driver, true),
      async () => {
        if (!unlisted) return;
        unlisted.server.closeAllConnections();
        await new Promise((resolveClose, reject) => unlisted.server.close((error) => (error ? reject(error) : resolveClose())));
      },
      () => stop(denied),
      () => stop(allowed),
      async () => {
        if (!reports) return;
        reports.closeAllConnections();
        await new Promise((resolveClose, reject) => reports.close((error) => (error ? reject(error) : resolveClose())));
      },
    ]) {
      try {
        await close();
      } catch {
        cleaned = false;
      }
    }
    operation.driverExit = driver?.exitCode ?? operation.driverExit;
    operation.cleanup = cleaned;
    operation.ok &&= cleaned;
    const safeOutput = driverOutput
      .replaceAll(token, '[fixture-token]')
      .split('\n')
      .filter((line) => !/bearer|authorization|cookie|password|secret|eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/i.test(line))
      .join('\n');
    await writeFile(join(outDir, 'driver.log'), safeOutput, { flag: 'wx', mode: 0o600 });
    await writeFile(join(outDir, 'operation.json'), `${JSON.stringify(operation, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    console.info(JSON.stringify({ event: 'family-client-operation-result', ok: operation.ok, phase: operation.phase, cleanup: operation.cleanup }));
  }
  if (!operation.ok) throw new Error(`family-client-operation-failed:${operation.phase}`);
  return operation;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      'contracts-root': { type: 'string' },
      'out-dir': { type: 'string' },
      platform: { type: 'string' },
      device: { type: 'string' },
      'timeout-ms': { type: 'string', default: '180000' },
    },
  });
  assert.equal(typeof values['contracts-root'], 'string');
  assert.equal(typeof values['out-dir'], 'string');
  await runFamilyClient({
    contracts: resolve(values['contracts-root']),
    outDir: resolve(values['out-dir']),
    platform: values.platform,
    device: values.device,
    timeoutMs: Number(values['timeout-ms']),
    command: positionals[0],
    args: positionals.slice(1),
  });
}
