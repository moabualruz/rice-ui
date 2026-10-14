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
const inventory = () => {
  const result = spawnSync('ps', ['-axo', 'pid=,pgid=,lstart=,comm='], { encoding: 'utf8' });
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
const owner = inventory().find((process) => process.pid === child.pid);
if (!owner) throw new Error('could not bind the owned Maestro process');
const receipt = { schema: 1, device, flow, flowSha256, args, owner, log, deadlineSeconds, started: new Date().toISOString(), state: 'running' };
const record = () => writeFileSync(resolve(out, 'run.json'), `${JSON.stringify(receipt, null, 2)}\n`);
record();
console.log(JSON.stringify({ owner, device, log }));
const signal = (members, name) => {
  for (const member of members) {
    if (inventory().some((process) => process.pid === member.pid && process.birth === member.birth)) {
      try {
        process.kill(member.pid, name);
      } catch (error) {
        if (error.code !== 'ESRCH') throw error;
      }
    }
  }
};
const stop = () => {
  const members = inventory().filter((process) => process.pgid === owner.pgid);
  signal(members, 'SIGTERM');
  setTimeout(() => signal(members, 'SIGKILL'), 2000).unref();
  return members;
};
let timedOut = false;
const timer = setTimeout(() => {
  timedOut = true;
  stop();
}, deadlineSeconds * 1000);
process.once('SIGTERM', stop);
process.once('SIGINT', stop);
const result = await completed;
clearTimeout(timer);
closeSync(fd);
const cleanup = stop();
for (let attempt = 0; attempt < 20; attempt++) {
  if (!inventory().some((process) => cleanup.some((owned) => process.pid === owned.pid && process.birth === owned.birth))) break;
  await new Promise((done) => setTimeout(done, 100));
}
const remaining = inventory().filter((process) => cleanup.some((owned) => process.pid === owned.pid && process.birth === owned.birth));
Object.assign(receipt, { state: 'terminal', result, timedOut, cleanup, remaining, finished: new Date().toISOString() });
record();
console.log(JSON.stringify({ result, timedOut, remaining }));
process.exitCode = timedOut || remaining.length ? 1 : (result.code ?? 1);
