// Node 24 on macOS/Linux. Retain native Maestro output and reap only its recorded process group.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const [device, flowArg, outArg] = process.argv.slice(2);
if (!device || !flowArg || !outArg || !['darwin', 'linux'].includes(process.platform)) {
  throw new Error('usage: node run-flow.mjs DEVICE FLOW OUT_DIR (macOS/Linux)');
}
const deadlineSeconds = Number(process.env.MAESTRO_DEADLINE_SECONDS ?? 2700);
if (!Number.isSafeInteger(deadlineSeconds) || deadlineSeconds < 1) throw new Error('invalid Maestro deadline');
const flow = resolve(flowArg);
const out = resolve(outArg);
const flowSha256 = createHash('sha256').update(readFileSync(flow)).digest('hex');
const inventory = (command = 'ps') => {
  const result = spawnSync(command, ['-axo', 'pid=,pgid=,lstart=,comm='], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' } });
  if (result.status !== 0) throw new Error('native process inventory failed');
  return result.stdout
    .split('\n')
    .map((line) => line.match(/^\s*(\d+)\s+(\d+)\s+(.{24})\s+(.+)$/))
    .filter(Boolean)
    .map((match) => ({ pid: Number(match[1]), pgid: Number(match[2]), birth: match[3], command: match[4] }));
};
inventory();
if (existsSync(resolve(out, 'run.json')) || existsSync(resolve(out, 'maestro.log'))) throw new Error('refusing to replace retained native output');
mkdirSync(out, { recursive: true });
const log = resolve(out, 'maestro.log');
const fd = openSync(log, 'w');
const driver = process.env.MAESTRO_REINSTALL_DRIVER === '1' ? '--reinstall-driver' : '--no-reinstall-driver';
const args = ['--device', device, 'test', driver, '--no-ansi', '--test-output-dir', resolve(out, 'artifacts'), flow];
const child = spawn('maestro', args, { detached: true, stdio: ['ignore', fd, fd] });
const completed = new Promise((done) => {
  child.once('error', () => done({ code: null, signal: null, error: 'maestro-spawn-failed' }));
  child.once('close', (code, signal) => done({ code, signal }));
});
let owner;
const owned = new Map();
const failures = [];
let timer;
let watcher;
let escalation;
let timedOut = false;
let result;
const failure = (error) => {
  if (failures.length < 8) failures.push({ name: error.name, code: error.code ?? 'native-supervisor-failed' });
};
const observe = (command) => {
  const rows = inventory(command);
  if (!owner) owner = rows.find((process) => process.pid === child.pid && process.pgid === child.pid);
  const anchored =
    (owner && rows.some((process) => process.pid === owner.pid && process.birth === owner.birth && process.pgid === owner.pgid)) ||
    rows.some((process) => [...owned.values()].some((member) => member.pid === process.pid && member.birth === process.birth && member.pgid === process.pgid));
  if (anchored) {
    for (const member of rows.filter((process) => process.pgid === child.pid)) owned.set(member.pid, member);
  }
  return rows;
};
const signal = (rows, name) => {
  for (const member of owned.values()) {
    if (rows.some((process) => process.pid === member.pid && process.birth === member.birth && process.pgid === member.pgid)) {
      try {
        process.kill(member.pid, name);
      } catch (error) {
        if (error.code !== 'ESRCH') failure(error);
      }
    }
  }
};
const stop = () => {
  try {
    signal(observe('/bin/ps'), 'SIGTERM');
  } catch (error) {
    failure(error);
    child.kill('SIGTERM');
  }
  escalation ??= setTimeout(() => {
    try {
      signal(observe('/bin/ps'), 'SIGKILL');
    } catch (error) {
      failure(error);
      child.kill('SIGKILL');
    }
  }, 2000);
};
const receipt = { schema: 1, device, flow, flowSha256, args, log, deadlineSeconds, started: new Date().toISOString(), state: 'running' };
const record = () => writeFileSync(resolve(out, 'run.json'), `${JSON.stringify(receipt, null, 2)}\n`);
const onSignal = () => {
  failures.push({ name: 'Signal', code: 'native-supervisor-interrupted' });
  stop();
};
process.once('SIGTERM', onSignal);
process.once('SIGINT', onSignal);
try {
  observe();
  if (!owner) throw new Error('could not bind the owned Maestro process');
  receipt.owner = owner;
  console.log(JSON.stringify({ owner, device, log }));
  record();
  watcher = setInterval(() => {
    try {
      observe();
    } catch (error) {
      failure(error);
      stop();
    }
  }, 1000);
  timer = setTimeout(() => {
    timedOut = true;
    stop();
  }, deadlineSeconds * 1000);
  result = await completed;
} catch (error) {
  failure(error);
} finally {
  clearInterval(watcher);
  clearTimeout(timer);
  stop();
  const deadline = Date.now() + 2000;
  while (Date.now() < deadline) {
    try {
      const rows = observe('/bin/ps');
      if (![...owned.values()].some((member) => rows.some((process) => process.pid === member.pid && process.birth === member.birth))) break;
    } catch (error) {
      failure(error);
      break;
    }
    await new Promise((done) => setTimeout(done, 100));
  }
  try {
    signal(observe('/bin/ps'), 'SIGKILL');
  } catch (error) {
    failure(error);
    child.kill('SIGKILL');
  }
  result ??= await completed;
  clearTimeout(escalation);
  await new Promise((done) => setTimeout(done, 100));
  let remaining = [];
  let verified = false;
  try {
    const rows = observe('/bin/ps');
    remaining = [...owned.values()].filter((member) => rows.some((process) => process.pid === member.pid && process.birth === member.birth));
    verified =
      Boolean(owner) &&
      !remaining.length &&
      !rows.some((process) => process.pgid === child.pid && ![...owned.values()].some((member) => process.pid === member.pid && process.birth === member.birth));
  } catch (error) {
    failure(error);
  }
  try {
    closeSync(fd);
  } catch (error) {
    failure(error);
  }
  Object.assign(receipt, {
    owner,
    state: 'terminal',
    result,
    timedOut,
    owned: [...owned.values()],
    remaining,
    cleanupVerified: verified,
    failures,
    finished: new Date().toISOString(),
  });
  try {
    record();
  } catch (error) {
    failure(error);
  }
  console.log(JSON.stringify(receipt));
  process.removeListener('SIGTERM', onSignal);
  process.removeListener('SIGINT', onSignal);
  process.exitCode = timedOut || failures.length || !verified ? 1 : (result.code ?? 1);
}
