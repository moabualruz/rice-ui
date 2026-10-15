// Node 24 on macOS. Prepare the pinned qualification driver; optionally compile it without booting a device.
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, copyFileSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, statfsSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repository = resolve(here, '../../..');
const [output, ...options] = process.argv.slice(2);
let archive;
let build = false;
for (let index = 0; index < options.length; index++) {
  if (options[index] === '--build' && !build) build = true;
  else if (options[index] === '--archive' && !archive && options[index + 1]) archive = resolve(options[++index]);
  else throw new Error('usage: node build-ipad-driver.mjs ABSOLUTE_OUTPUT [--archive PINNED_ARCHIVE] [--build]');
}
if (process.platform !== 'darwin' || !output || !isAbsolute(output)) throw new Error('macOS and an absolute output path are required');
const out = resolve(realpathSync(dirname(output)), basename(output));
const inside = relative(repository, out);
if (!inside.startsWith('../') || existsSync(out)) throw new Error('output must be new and outside the repository');
const pin = JSON.parse(readFileSync(resolve(here, 'ipad-driver/source.json'), 'utf8'));
const sha = (file) => createHash('sha256').update(readFileSync(file)).digest('hex');
const patch = resolve(here, 'ipad-driver/maestro-2.11.0.patch');
if (sha(patch) !== pin.patchSHA256 || sha(resolve(here, 'ipad-driver', pin.license.path)) !== pin.license.sha256) throw new Error('pinned patch/license changed');
mkdirSync(out, { mode: 0o700 });
const record = { schema: 1, state: 'preparing', startedAt: new Date().toISOString(), source: pin, output: out, build, phases: [] };
const write = () => writeFileSync(resolve(out, 'run.json'), `${JSON.stringify(record, null, 2)}\n`);
const inventory = () => {
  const result = spawnSync('/bin/ps', ['-axo', 'pid=,ppid=,pgid=,lstart=,comm='], { encoding: 'utf8', env: { ...process.env, LC_ALL: 'C' } });
  if (result.status !== 0) throw new Error('native inventory refused');
  return result.stdout.split('\n').flatMap((line) => {
    const match = line.match(/^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.{24})\s+(.+)$/);
    return match ? [{ pid: Number(match[1]), ppid: Number(match[2]), pgid: Number(match[3]), birth: match[4], command: match[5] }] : [];
  });
};
const same = (a, b) => a.pid === b.pid && a.birth === b.birth;
const nativeEnvironment = Object.fromEntries(['HOME', 'PATH', 'USER', 'LOGNAME', 'LANG', 'LC_ALL'].filter((key) => process.env[key]).map((key) => [key, process.env[key]]));
async function native(phase, command, args, seconds, cwd = out, env = nativeEnvironment) {
  const descriptor = openSync(resolve(out, `${phase}.log`), 'wx', 0o600);
  const child = spawn('gtimeout', ['--signal=TERM', '--kill-after=15s', `${seconds}s`, command, ...args], { cwd, env, detached: true, stdio: ['ignore', descriptor, descriptor] });
  closeSync(descriptor);
  const completed = new Promise((done) => {
    child.once('error', (error) => done({ code: null, error: error.code }));
    child.once('close', (code, signal) => done({ code, signal }));
  });
  const row = { phase, startedAt: new Date().toISOString(), timeoutSeconds: seconds, pid: child.pid, owners: [] };
  const observed = new Map();
  const observe = () => {
    const rows = inventory();
    const root = rows.find((item) => item.pid === child.pid);
    if (root && !row.owner) row.owner = root;
    const ids = new Set([...observed.values()].filter((item) => rows.some((current) => same(item, current))).map((item) => item.pid));
    if (row.owner && rows.some((item) => same(item, row.owner))) ids.add(row.owner.pid);
    let changed = true;
    while (changed) {
      changed = false;
      for (const item of rows) {
        if (!ids.has(item.pid) && (ids.has(item.ppid) || (root && item.pgid === root.pgid))) {
          ids.add(item.pid);
          observed.set(item.pid, item);
          changed = true;
        }
      }
    }
    if (row.owner) observed.set(row.owner.pid, row.owner);
    row.owners = [...observed.values()];
    row.observedAt = new Date().toISOString();
    write();
    return rows;
  };
  const observeSafely = () => {
    try {
      return observe();
    } catch (error) {
      row.observationFailure ??= error.message;
      return undefined;
    }
  };
  record.phases.push(row);
  let watcher;
  let result;
  try {
    observeSafely();
    console.log(JSON.stringify({ phase, owner: row.owner, output: out, timeoutSeconds: seconds }));
    watcher = setInterval(observeSafely, 1000);
    result = await completed;
  } finally {
    result ??= await completed;
    clearInterval(watcher);
    const final = observeSafely();
    Object.assign(row, {
      result,
      finishedAt: new Date().toISOString(),
      remaining: final ? row.owners.filter((item) => final.some((current) => same(item, current))) : row.owners,
    });
    write();
  }
  if (result.code !== 0 || (phase === 'build' && !row.owner) || row.observationFailure) throw new Error(`native ${phase} refused`);
}

try {
  const archivePath = resolve(out, 'source.tar.gz');
  if (archive) {
    if (!lstatSync(archive).isFile() || sha(archive) !== pin.archiveSHA256) throw new Error('source archive digest refused');
    copyFileSync(archive, archivePath);
  } else {
    await native('download', 'curl', ['--fail', '--location', '--silent', '--show-error', '--max-time', '120', '--retry', '0', '--output', archivePath, pin.archiveURL], 125);
  }
  if (sha(archivePath) !== pin.archiveSHA256) throw new Error('source archive digest refused');
  const source = resolve(out, 'source');
  mkdirSync(source);
  await native(
    'extract',
    'tar',
    ['-xzf', archivePath, '--strip-components', '1', '-C', source, 'mobile-dev-inc-Maestro-c8c361b/maestro-ios-xctest-runner', 'mobile-dev-inc-Maestro-c8c361b/LICENSE'],
    30,
  );
  for (const file of pin.files) if (sha(resolve(source, file.path)) !== file.upstreamSHA256) throw new Error('upstream source digest refused');
  await native('patch-check', 'git', ['apply', '--check', patch], 30, source);
  await native('patch-apply', 'git', ['apply', patch], 30, source);
  for (const file of pin.files) if (sha(resolve(source, file.path)) !== file.patchedSHA256) throw new Error('patched source digest refused');
  record.preparedSource = source;
  record.patchedSourcesVerified = true;
  if (build) {
    const disk = statfsSync(out, { bigint: true });
    if (disk.bavail * disk.bsize < 4n * 1024n ** 3n) throw new Error('compiler storage refused');
    const temporary = resolve(out, 'compiler-tmp');
    mkdirSync(temporary, { mode: 0o700 });
    const env = { ...nativeEnvironment };
    env.TMPDIR = `${temporary}/`;
    await native(
      'build',
      'xcodebuild',
      [
        'build-for-testing',
        '-project',
        resolve(source, 'maestro-ios-xctest-runner/maestro-driver-ios.xcodeproj'),
        '-scheme',
        'maestro-driver-ios',
        '-destination',
        'generic/platform=iOS Simulator',
        '-derivedDataPath',
        resolve(out, 'derived-data'),
        '-clonedSourcePackagesDirPath',
        resolve(out, 'source-packages'),
        '-disableAutomaticPackageResolution',
        '-onlyUsePackageVersionsFromResolvedFile',
        'ARCHS=arm64',
        'IPHONEOS_DEPLOYMENT_TARGET=15.0',
        'CODE_SIGNING_ALLOWED=YES',
        'CODE_SIGN_IDENTITY=-',
        'CODE_SIGNING_REQUIRED=YES',
      ],
      900,
      repository,
      env,
    );
  }
  record.state = 'terminal';
  record.result = 'pass';
} catch (error) {
  record.state = 'terminal';
  record.result = 'fail';
  record.failure = error.message;
  process.exitCode = 1;
} finally {
  record.finishedAt = new Date().toISOString();
  try {
    const current = inventory();
    record.pendingNativeOwners = record.phases.flatMap((phase) => phase.owners).filter((item) => current.some((candidate) => same(item, candidate)));
    record.unverifiedNativePhases = record.phases.filter((phase) => !phase.result || phase.observationFailure).map((phase) => phase.phase);
    record.cleanupVerified = record.pendingNativeOwners.length === 0 && record.unverifiedNativePhases.length === 0;
  } catch (error) {
    record.cleanupVerified = false;
    record.cleanupFailure = error.message;
  }
  if (!record.cleanupVerified) {
    record.result = 'fail';
    record.failure ??= 'recorded native owners remain; preserve successful native phase for later closeout';
    process.exitCode = 1;
  }
  write();
  console.log(JSON.stringify({ result: record.result, cleanupVerified: record.cleanupVerified, output: out, failure: record.failure }));
}
