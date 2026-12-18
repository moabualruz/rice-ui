// set-version.mjs X.Y.Z [--lock]: one command sets the version of the five published packages and every sibling
// dependency, and the base library version the component manifest files record for those packages (scripts/versions-lib.mjs). With --lock the lockfile is refreshed offline. `node scripts/set-version.mjs
// --check` only verifies lockstep and exits 1 on a mismatch (CI runs it through the tests as well).
import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { checkLockstep, setVersion } from './versions-lib.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
if (args.includes('--check')) {
  const problems = checkLockstep(root);
  for (const p of problems) console.error(`FAIL ${p}`);
  console.log(problems.length === 0 ? 'lockstep: ok' : `lockstep: ${problems.length} problem(s)`);
  process.exit(problems.length === 0 ? 0 : 1);
}
const version = args.find((a) => !a.startsWith('--'));
if (!version) {
  console.error('usage: node scripts/set-version.mjs X.Y.Z [--lock] | --check');
  process.exit(2);
}
const changed = setVersion(root, version);
for (const f of changed) console.log(`updated ${f.slice(root.length + 1)}`);
if (args.includes('--lock')) {
  const r = spawnSync('npm', ['install', '--package-lock-only', '--offline'], { cwd: root, stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
const problems = checkLockstep(root);
for (const p of problems) console.error(`FAIL ${p}`);
process.exit(problems.length === 0 ? 0 : 1);
