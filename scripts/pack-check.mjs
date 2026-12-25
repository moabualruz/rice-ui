// pack-check.mjs: pack the published packages, check what is inside, run the registry dry run and the package linters
// (ticket rice-ui-v1/06). Nothing is published and nothing is written to a registry.
//
//   node scripts/pack-check.mjs [--nexus-dry-run] [--skip-lint] [--skip-sbom]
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
import { checkFileList, extractJson, LOCAL_PATH, packEntries, portableSbom, redactRegistry, STYLE_SHEETS, styleSheetProblems } from './pack-lib.mjs';
import { publishTargetError } from './publish-target.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
// The publish target is the operator's: the private npm-hosted registry comes from the environment (a repository variable in CI), never from a tracked file.
const REGISTRY = process.env.RICE_UI_PUBLISH_REGISTRY ?? '';
const PACKAGES = ['tokens', 'core', 'web', 'native', 'editors'].map((d) => ({ dir: `packages/${d}`, name: `@moabualruz/rice-ui-${d}` }));
const workspaceManifests = new Map(
  PACKAGES.map(({ dir }) => {
    const manifest = JSON.parse(readFileSync(join(repo, dir, 'package.json'), 'utf8'));
    return [`${manifest.name}@${manifest.version}`, manifest];
  }),
);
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

function runtimeDependencyRefs(manifest, dependencyNode) {
  const dependencies = manifest.dependencies ?? {};
  const optionalDependencies = manifest.optionalDependencies ?? {};
  const peerDependencies = manifest.peerDependencies ?? {};
  const optionalPeers = new Set(
    Object.entries(manifest.peerDependenciesMeta ?? {})
      .filter(([, metadata]) => metadata.optional === true)
      .map(([name]) => name),
  );
  const required = new Set([...Object.keys(dependencies), ...Object.keys(peerDependencies).filter((name) => !optionalPeers.has(name))]);
  const allowed = new Set([...required, ...Object.keys(optionalDependencies), ...Object.keys(peerDependencies)]);
  const refsByName = new Map();

  for (const ref of dependencyNode.dependsOn ?? []) {
    const names = [...allowed].filter((name) => ref.startsWith(`${name}@`));
    if (names.length > 1) throw new Error(`dependency reference ${ref} matches multiple manifest entries`);
    if (names.length === 1) {
      const [name] = names;
      if (refsByName.has(name)) throw new Error(`manifest dependency ${name} resolves to multiple package references`);
      refsByName.set(name, ref);
    }
  }

  for (const name of required) {
    if (!refsByName.has(name)) throw new Error(`required runtime dependency ${name} has no resolved SBOM reference`);
  }

  return [...refsByName.values()];
}

function normalizeWorkspaceSbom(raw, manifest, version) {
  if (raw.bomFormat !== 'CycloneDX' || !raw.specVersion || !Array.isArray(raw.components) || !Array.isArray(raw.dependencies)) {
    throw new Error('npm sbom output is missing CycloneDX components or dependency edges');
  }
  if (manifest.version !== version) throw new Error(`workspace manifest version ${manifest.version} differs from packed version ${version}`);

  const packageRef = `${manifest.name}@${version}`;
  const rootRef = raw.metadata?.component?.['bom-ref'];
  if (!rootRef) throw new Error('npm sbom output has no root component reference');

  const componentsByRef = new Map();
  for (const component of raw.components) {
    const ref = component['bom-ref'];
    if (typeof ref !== 'string' || componentsByRef.has(ref)) throw new Error(`SBOM component reference is missing or duplicated: ${ref ?? '(none)'}`);
    componentsByRef.set(ref, component);
  }

  const dependencyNodesByRef = new Map();
  for (const node of raw.dependencies) {
    if (typeof node.ref !== 'string' || dependencyNodesByRef.has(node.ref)) throw new Error(`SBOM dependency reference is missing or duplicated: ${node.ref ?? '(none)'}`);
    dependencyNodesByRef.set(node.ref, node);
  }

  const subject = componentsByRef.get(packageRef);
  if (!subject || subject.version !== version) throw new Error(`SBOM has no component for ${packageRef}`);
  const expectedPurl = `pkg:npm/%40${manifest.name.slice(1)}@${version}`;
  if (subject.purl !== expectedPurl) throw new Error(`SBOM component PURL does not identify ${packageRef}`);
  if (!dependencyNodesByRef.has(packageRef)) throw new Error(`SBOM dependency graph has no node for ${packageRef}`);

  const reachable = new Set();
  const normalizedEdges = new Map();
  const pending = [packageRef];

  while (pending.length > 0) {
    const ref = pending.pop();
    if (reachable.has(ref)) continue;
    if (ref === rootRef && ref !== packageRef) throw new Error(`runtime dependency graph reaches root workspace ${rootRef}`);

    const node = dependencyNodesByRef.get(ref);
    if (!node) throw new Error(`runtime dependency ${ref} has no SBOM graph node`);
    if (ref !== packageRef && !componentsByRef.has(ref)) throw new Error(`runtime dependency ${ref} has no SBOM component`);

    const workspace = workspaceManifests.get(ref);
    const edges = workspace ? runtimeDependencyRefs(workspace, node) : (node.dependsOn ?? []);
    reachable.add(ref);
    normalizedEdges.set(ref, edges);

    for (const dependencyRef of edges) {
      if (dependencyRef === rootRef) throw new Error(`runtime dependency ${ref} points to root workspace ${rootRef}`);
      if (!componentsByRef.has(dependencyRef)) throw new Error(`runtime dependency ${dependencyRef} has no SBOM component`);
      if (!dependencyNodesByRef.has(dependencyRef)) throw new Error(`runtime dependency ${dependencyRef} has no SBOM graph node`);
      pending.push(dependencyRef);
    }
  }

  const metadataSubject = { ...subject, name: manifest.name };
  const components = raw.components
    .filter((component) => component['bom-ref'] !== packageRef && reachable.has(component['bom-ref']))
    .map((component) => {
      const workspace = workspaceManifests.get(component['bom-ref']);
      return workspace ? { ...component, name: workspace.name } : component;
    });
  const dependencies = [...reachable].map((ref) => ({ ref, dependsOn: normalizedEdges.get(ref) }));
  const refs = new Set([metadataSubject['bom-ref'], ...components.map((component) => component['bom-ref'])]);

  if (refs.size !== components.length + 1) throw new Error('normalized SBOM has duplicate component references');
  for (const node of dependencies) {
    if (!refs.has(node.ref)) throw new Error(`normalized SBOM graph root ${node.ref} has no component`);
    for (const ref of node.dependsOn) {
      if (!refs.has(ref)) throw new Error(`normalized SBOM edge ${node.ref} -> ${ref} has no component`);
    }
  }
  if (dependencies.some((node) => node.ref === rootRef || node.dependsOn.includes(rootRef))) {
    throw new Error(`normalized SBOM still references root workspace ${rootRef}`);
  }

  return {
    document: {
      ...raw,
      metadata: { ...raw.metadata, component: metadataSubject },
      components,
      dependencies,
    },
    runtimeDependencyCount: reachable.size - 1,
  };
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
        if (LOCAL_PATH.test(text)) fail(`${name}: ${p.slice(dir.length + 1)} contains a local absolute path`);
        if (/(_authToken|npm_[A-Za-z0-9]{30,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)/.test(text)) fail(`${name}: ${p.slice(dir.length + 1)} looks like it holds a credential`);
      }
    }
  };
  scan(dir);
  if (STYLE_SHEETS[name]) {
    const css = readFileSync(join(dir, 'package', STYLE_SHEETS[name].file), 'utf8');
    for (const problem of styleSheetProblems(name, css, STYLE_SHEETS[name])) fail(problem);
  }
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

// 4. credential hygiene, plus optional pre-publish Nexus dry run (--nexus-dry-run, run via `just release-nexus-check`)
const credentialVars = Object.keys(process.env).filter((k) => /^(NPM_TOKEN|NODE_AUTH_TOKEN)$/.test(k) || /^npm_config_.*(authtoken|_auth)/i.test(k));
if (credentialVars.length > 0) fail(`a credential variable is set in the environment (${credentialVars.join(', ')}); the dry run needs none`);
const repoNpmrc = readFileSync(join(repo, '.npmrc'), 'utf8');
if (/_auth|:_authToken|_password/i.test(repoNpmrc.replace(/^#.*$/gm, ''))) fail('the repository .npmrc holds a credential key');
const cleanEnv = { ...process.env };
delete cleanEnv.RICE_UI_PUBLISH;
const runNexusDryRun = flags.has('--nexus-dry-run');
if (runNexusDryRun) {
  const targetProblem = publishTargetError(REGISTRY);
  if (targetProblem) fail(`--nexus-dry-run requires RICE_UI_PUBLISH_REGISTRY (${targetProblem})`);
}
for (const info of runNexusDryRun && !publishTargetError(REGISTRY) ? report.packages : []) {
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
    // ./stylex-themes is StyleX source a consumer's bundler compiles (bundler resolution, extensionless import of
    // ./tokens.stylex); node16 resolution does not apply to it.
    // All published packages are ESM only and are consumed by bundlers (Vite, Metro, Storybook), never by Node's CommonJS
    // resolver, hence the esm-only profile. Non-code entry points (CSS, fonts, JSON) have no types to check.
    const assets = { tokens: ['./themes.css', './fonts/*', './design/*', './stylex-themes'], web: ['./stylex.css', './components.json'], editors: ['./web/stylex.css'] }[
      info.name.split('-').pop()
    ];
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
    const basename = info.filename.replace(/\.tgz$/, '');
    const rawSbomFile = join(out, `${basename}.sbom.raw.cdx.json`);
    writeFileSync(rawSbomFile, sbom.stdout);
    if (sbom.status !== 0) {
      fail(`${p.name}: npm sbom exited ${sbom.status}`);
      continue;
    }
    let doc;
    try {
      doc = JSON.parse(sbom.stdout);
    } catch (e) {
      fail(`${p.name}: npm sbom did not print valid JSON (${e instanceof Error ? e.message : e}); exit ${sbom.status}`);
      continue;
    }
    let normalized;
    try {
      normalized = normalizeWorkspaceSbom(doc, workspaceManifests.get(`${p.name}@${info.version}`), info.version);
    } catch (error) {
      fail(`${p.name}: per-package SBOM validation failed: ${error instanceof Error ? error.message : error}`);
      continue;
    }
    const sbomFile = join(out, `${basename}.sbom.cdx.json`);
    try {
      writeFileSync(sbomFile, `${portableSbom(normalized.document, repo)}\n`);
    } catch (error) {
      fail(`${p.name}: ${error.message}`);
      continue;
    }
    info.sbom = {
      file: sbomFile.slice(out.length + 1),
      rawFile: rawSbomFile.slice(out.length + 1),
      rawSha256: createHash('sha256').update(readFileSync(rawSbomFile)).digest('hex'),
      subject: p.name,
      version: info.version,
      specVersion: normalized.document.specVersion,
      components: normalized.document.components.length,
      runtimeDependencyCount: normalized.runtimeDependencyCount,
      sha256: createHash('sha256').update(readFileSync(sbomFile)).digest('hex'),
    };
    note(`sbom ${p.name}@${info.version}: CycloneDX ${normalized.document.specVersion}, ${normalized.document.components.length} runtime components`);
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
