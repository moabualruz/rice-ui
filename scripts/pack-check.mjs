// pack-check.mjs: pack the published packages, check what is inside, run the registry dry run and the package linters
// (ticket rice-ui-v1/06). Nothing is published and nothing is written to a registry.
//
//   node scripts/pack-check.mjs [--skip-lint] [--skip-sbom]
//   RICE_UI_PACK_DIR  where tarballs and the report go (default <repo>/.pack, on the runner-owned work disk; a RAM-backed
//                     directory such as /tmp or /dev/shm is refused)
//
// Checks, each failing the run: (1) `npm pack` of the published workspaces; (2) every file in every tarball matches
// scripts/pack-allowlist.json, every required file is present, and no text file holds a local absolute path;
// (3) sizes, sha256 and sha512 are recorded in pack-report.json; (4) `npm publish --dry-run --registry <nexus>` on
// each tarball exits 0 and names the package, version and tag, with no credential in the environment or the output;
// (5) publint 0.3.25 and @arethetypeswrong/cli 0.18.5 pass on each tarball (through npx with exact versions);
// (6) `npm sbom --sbom-format cyclonedx` is valid JSON with the CycloneDX markers for each package.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkFileList, extractJson, packEntries, redactRegistry } from './pack-lib.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// The publish target is the operator's: the private npm-hosted registry comes from the environment (a repository variable in CI), never from a tracked file.
const REGISTRY = process.env.RICE_UI_PUBLISH_REGISTRY ?? '';
const PACKAGES = ['tokens', 'core', 'web', 'native', 'editors'].map((d) => ({ dir: `packages/${d}`, name: `@moabualruz/rice-ui-${d}` }));
const flags = new Set(process.argv.slice(2));
const failures = [];
const fail = (message) => {
  failures.push(message);
  console.error(`FAIL ${message}`);
};
const note = (message) => console.log(message);

const out = resolve(process.env.RICE_UI_PACK_DIR ?? join(repo, '.pack'));
for (const ram of [tmpdir(), '/tmp', '/dev/shm', '/run']) {
  if (out === resolve(ram) || out.startsWith(resolve(ram) + sep)) {
    console.error(`pack-check: ${out} is under ${ram}, which may be RAM-backed; set RICE_UI_PACK_DIR to a directory on the runner disk`);
    process.exit(2);
  }
}
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });

function run(command, args, options = {}) {
  const r = spawnSync(command, args, { cwd: repo, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...options });
  return { status: r.status ?? 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

// 1. pack
const packArgs = ['pack', '--json', '--pack-destination', out, ...PACKAGES.flatMap((p) => ['-w', p.dir])];
const packed = run('npm', packArgs);
if (packed.status !== 0) {
  console.error(packed.stderr);
  console.error('pack-check: npm pack failed');
  process.exit(1);
}
const packResult = packEntries(extractJson(packed.stdout));
if (packResult.size === 0) {
  console.error(`pack-check: could not read the npm pack JSON:\n${packed.stdout.slice(0, 2000)}`);
  process.exit(1);
}
const allow = JSON.parse(readFileSync(join(repo, 'scripts', 'pack-allowlist.json'), 'utf8'));
const report = {
  generatedAt: new Date().toISOString(),
  node: process.version,
  npm: run('npm', ['--version']).stdout.trim(),
  registry: REGISTRY ? 'RICE_UI_PUBLISH_REGISTRY' : null,
  packages: [],
};

for (const { name } of PACKAGES) {
  const entry = packResult.get(name);
  if (!entry) {
    fail(`${name}: npm pack returned no entry`);
    continue;
  }
  const tarball = join(out, entry.filename);
  const bytes = readFileSync(tarball);
  const files = entry.files.map((f) => f.path);
  for (const problem of checkFileList(name, files, allow[name])) fail(problem);

  // Content scan of the unpacked tarball: local absolute paths, credentials.
  const dir = join(out, `unpacked-${entry.filename.replace(/\.tgz$/, '')}`);
  mkdirSync(dir, { recursive: true });
  const tar = run('tar', ['-xzf', tarball, '-C', dir]);
  if (tar.status !== 0) fail(`${name}: tar could not read the tarball: ${tar.stderr.trim()}`);
  const scan = (d) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) scan(p);
      else if (/\.(js|mjs|cjs|ts|tsx|json|css|md|txt)$/.test(n)) {
        const text = readFileSync(p, 'utf8');
        if (/\/(Users|home)\/[A-Za-z0-9._-]+\//.test(text)) fail(`${name}: ${p.slice(dir.length + 1)} contains a local absolute path`);
        if (/(_authToken|npm_[A-Za-z0-9]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/.test(text)) fail(`${name}: ${p.slice(dir.length + 1)} looks like it holds a credential`);
      }
    }
  };
  scan(dir);
  try {
    const manifest = JSON.parse(readFileSync(join(dir, 'package', 'package.json'), 'utf8'));
    if (manifest.publishConfig && 'registry' in manifest.publishConfig) fail(`${name}: package.json carries publishConfig.registry; the publish target comes from the environment`);
  } catch (error) {
    fail(`${name}: could not read package/package.json from the tarball (${error.code ?? error.message})`);
  }
  rmSync(dir, { recursive: true, force: true });

  const info = {
    name,
    version: entry.version,
    filename: entry.filename,
    size: bytes.length,
    unpackedSize: entry.unpackedSize,
    fileCount: files.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
    sha512: createHash('sha512').update(bytes).digest('hex'),
    shasum: entry.shasum,
    integrity: entry.integrity,
    files,
  };
  report.packages.push(info);
  note(`packed ${name}@${entry.version}: ${info.fileCount} files, ${info.size} bytes, sha256 ${info.sha256}`);
}

// 4. registry dry run, no credential
const credentialVars = Object.keys(process.env).filter((k) => /^(NPM_TOKEN|NODE_AUTH_TOKEN)$/.test(k) || /^npm_config_.*(authtoken|_auth)/i.test(k));
if (credentialVars.length > 0) fail(`a credential variable is set in the environment (${credentialVars.join(', ')}); the dry run needs none`);
const repoNpmrc = readFileSync(join(repo, '.npmrc'), 'utf8');
if (/_auth|:_authToken|_password/i.test(repoNpmrc.replace(/^#.*$/gm, ''))) fail('the repository .npmrc holds a credential key');
const cleanEnv = { ...process.env };
delete cleanEnv.RICE_UI_PUBLISH;
if (!REGISTRY) {
  if (process.env.CI) fail('RICE_UI_PUBLISH_REGISTRY is unset: set the repository variable RICE_NPM_HOSTED_REGISTRY for the registry dry run');
  else note('registry dry run skipped: set RICE_UI_PUBLISH_REGISTRY to the private npm-hosted registry to run it');
}
for (const info of REGISTRY ? report.packages : []) {
  const r = run('npm', ['publish', join(out, info.filename), '--dry-run', '--registry', REGISTRY], { env: cleanEnv });
  const text = `${r.stdout}\n${r.stderr}`;
  // Once the version is on the registry (first publish of 0.1.0, ticket rice-ui-v1/12) npm refuses even a dry run with a conflict. The
  // registry answered, the repository is the intended one and the version exists: that is the expected state until the next version bump.
  if (r.status !== 0 && text.includes(`You cannot publish over the previously published versions: ${info.version}`) && !/(_authToken|npm_[A-Za-z0-9]{30,}|Bearer )/.test(text)) {
    info.dryRun = { exit: r.status, line: null, conflict: 'version already published' };
    note(`dry run ${info.name}@${info.version}: exit ${r.status}; the registry already has this version (expected after the publish)`);
    continue;
  }
  if (r.status !== 0) fail(`${info.name}: npm publish --dry-run exited ${r.status}: ${text.trim().split('\n').slice(-3).join(' | ')}`);
  const line = text.split('\n').find((l) => l.includes('Publishing to') && l.includes('dry-run'));
  if (!line?.includes(REGISTRY) || !/with tag latest/.test(line)) fail(`${info.name}: the dry run did not report the registry and tag (${line ?? 'no Publishing line'})`);
  if (!text.includes(`+ ${info.name}@${info.version}`)) fail(`${info.name}: the dry run did not print the intended name and version`);
  if (/(_authToken|npm_[A-Za-z0-9]{30,}|Bearer )/.test(text)) fail(`${info.name}: the dry run output contains a credential`);
  info.dryRun = { exit: r.status, line: redactRegistry(line?.replace(/^npm notice /, ''), REGISTRY) ?? null };
  note(`dry run ${info.name}@${info.version}: exit ${r.status}; ${info.dryRun.line}`);
}

// 5. publint and attw on the tarballs
if (!flags.has('--skip-lint')) {
  for (const info of report.packages) {
    const tarball = join(out, info.filename);
    const lint = run('npx', ['--yes', 'publint@0.3.25', tarball, '--strict']);
    info.publint = { exit: lint.status, output: `${lint.stdout}${lint.stderr}`.trim().split('\n').slice(-8).join('\n') };
    if (lint.status !== 0) fail(`${info.name}: publint 0.3.25 reported problems:\n${info.publint.output}`);
    // All published packages are ESM only and are consumed by bundlers (Vite, Metro, Storybook), never by Node's CommonJS
    // resolver, hence the esm-only profile. Non-code entry points (CSS, fonts, JSON) have no types to check.
    const assets = { tokens: ['./themes.css', './fonts/*'], web: ['./stylex.css', './components.json'], editors: ['./web/stylex.css'] }[info.name.split('-').pop()];
    const attwArgs = ['--yes', '@arethetypeswrong/cli@0.18.5', tarball, '--format', 'ascii', '--profile', 'esm-only'];
    if (assets) attwArgs.push('--exclude-entrypoints', ...assets);
    const attw = run('npx', attwArgs);
    info.attw = { exit: attw.status, output: `${attw.stdout}${attw.stderr}`.trim().split('\n').slice(-14).join('\n') };
    if (attw.status !== 0) fail(`${info.name}: @arethetypeswrong/cli 0.18.5 reported problems:\n${info.attw.output}`);
    note(`lint ${info.name}: publint exit ${lint.status}, attw exit ${attw.status}`);
  }
}

// 6. SBOM
if (!flags.has('--skip-sbom')) {
  for (const p of PACKAGES) {
    const info = report.packages.find((x) => x.name === p.name);
    const sbom = run('npm', ['sbom', '--sbom-format', 'cyclonedx', '-w', p.dir]);
    let doc;
    try {
      doc = JSON.parse(sbom.stdout);
    } catch (e) {
      fail(`${p.name}: npm sbom did not print valid JSON (${e instanceof Error ? e.message : e}); exit ${sbom.status}`);
      continue;
    }
    if (doc.bomFormat !== 'CycloneDX' || !doc.specVersion || !Array.isArray(doc.components)) fail(`${p.name}: the SBOM lacks CycloneDX markers`);
    const sbomFile = join(out, `${info.filename.replace(/\.tgz$/, '')}.sbom.cdx.json`);
    writeFileSync(sbomFile, `${JSON.stringify(doc, null, 2)}\n`);
    info.sbom = {
      file: sbomFile.slice(out.length + 1),
      specVersion: doc.specVersion,
      components: doc.components.length,
      sha256: createHash('sha256').update(readFileSync(sbomFile)).digest('hex'),
    };
    note(`sbom ${p.name}: CycloneDX ${doc.specVersion}, ${doc.components.length} components`);
  }
}

report.ok = failures.length === 0;
report.failures = failures;
writeFileSync(join(out, 'pack-report.json'), `${JSON.stringify(report, null, 2)}\n`);
note(`report: ${join(out, 'pack-report.json')}`);
if (failures.length > 0) {
  console.error(`pack-check: ${failures.length} failure(s)`);
  process.exit(1);
}
note('pack-check: ok');
