import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstatSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const contractRoot = join(root, 'contracts/rice-contracts');
const profileRoot = join(contractRoot, 'api-standard/v1');
const lockPath = join(root, 'vendir.lock.yml');
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

function removeResolved(value) {
  if (Array.isArray(value)) {
    for (const entry of value) removeResolved(entry);
    return;
  }
  if (!value || typeof value !== 'object') return;
  delete value.resolved;
  for (const entry of Object.values(value)) removeResolved(entry);
}

function filesUnder(directory, prefix = '') {
  const files = [];
  for (const name of readdirSync(directory).sort()) {
    if (name === 'node_modules') continue;
    const path = join(directory, name);
    const key = prefix ? `${prefix}/${name}` : name;
    const stat = lstatSync(path);
    if (stat.isDirectory()) files.push(...filesUnder(path, key));
    else if (stat.isFile()) files.push({ path, key });
    else throw new Error(`vendored contracts contain a nonregular entry: ${key}`);
  }
  return files;
}

function sourceRevision(lockBytes) {
  const lock = parse(lockBytes.toString('utf8'));
  const revision = lock?.directories?.find(({ path }) => path === 'contracts/rice-contracts')?.contents?.[0]?.git?.sha;
  if (typeof revision !== 'string' || !/^[a-f0-9]{40}$/.test(revision)) throw new Error('vendir lock does not pin rice-contracts to a commit');
  return revision;
}

export function normalizeVendoredContracts({ contractDirectory = contractRoot, workspaceRoot = root, revision = sourceRevision(readFileSync(lockPath)) } = {}) {
  if (!/^[a-f0-9]{40}$/.test(revision)) throw new Error('rice-contracts revision is invalid');
  contractDirectory = resolve(contractDirectory);
  workspaceRoot = resolve(workspaceRoot);
  const profileDirectory = join(contractDirectory, 'api-standard/v1');
  const lockFile = join(profileDirectory, 'package-lock.json');
  const lock = JSON.parse(readFileSync(lockFile, 'utf8'));
  removeResolved(lock);
  writeFileSync(lockFile, `${JSON.stringify(lock, null, 2)}\n`);
  writeFileSync(join(contractDirectory, 'REVISION'), `${revision}\n`);

  const sumsPath = join(profileDirectory, 'SHA256SUMS');
  const entries = filesUnder(profileDirectory)
    .filter(({ key }) => !['SHA256SUMS', 'route-manifest.json', 'route-manifest.sha256'].includes(key))
    .map(({ path, key }) => ({ hash: digest(readFileSync(path)), path: `api-standard/v1/${key}` }))
    .sort((left, right) => left.hash.localeCompare(right.hash) || left.path.localeCompare(right.path));
  const sums = Buffer.from(`${entries.map(({ hash, path }) => `${hash}  ${path}`).join('\n')}\n`);
  writeFileSync(sumsPath, sums);

  const profileDigest = digest(sums);
  const routePath = join(profileDirectory, 'route-manifest.json');
  const route = JSON.parse(readFileSync(routePath, 'utf8'));
  route.profileDigest = profileDigest;
  const routeBytes = Buffer.from(`${JSON.stringify(route, null, 2)}\n`);
  writeFileSync(routePath, routeBytes);
  writeFileSync(join(profileDirectory, 'route-manifest.sha256'), `${digest(routeBytes)}  api-standard/v1/route-manifest.json\n`);
  const ownedRoutePath = join(workspaceRoot, 'packages/core/test/fixtures/api-standard.routes.json');
  const ownedRoute = JSON.parse(readFileSync(ownedRoutePath, 'utf8'));
  ownedRoute.profileDigest = profileDigest;
  writeFileSync(ownedRoutePath, `${JSON.stringify(ownedRoute, null, 2)}\n`);
  return { revision, entries: entries.length };
}

export function syncRiceContracts({ spawn = spawnSync } = {}) {
  const sync = spawn('vendir', ['sync', '--locked', '--chdir', root], { cwd: root, stdio: 'inherit' });
  if (sync.error || sync.status !== 0) throw new Error(`vendir sync failed (${sync.error?.code ?? sync.signal ?? sync.status ?? 'unknown'})`);
  return normalizeVendoredContracts();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const result = syncRiceContracts();
    console.log(`rice-contracts ${result.revision}: normalized ${result.entries} profile files`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
