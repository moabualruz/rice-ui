import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

export const CSP = "default-src 'self'";
export const SUPPORTED = ['Button', 'Kbd', 'Badge', 'Notice'];
export const NEGATIVE_CASES = ['pressable', 'dialog', 'popover'];
export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

export function assertIndependentOutput(packDir, proofDir) {
  const canonical = (path) => {
    const absolute = resolve(path);
    let parent = absolute;
    while (!existsSync(parent)) parent = dirname(parent);
    return resolve(realpathSync(parent), relative(parent, absolute));
  };
  const pack = canonical(packDir);
  const proof = canonical(proofDir);
  const rel = relative(pack, proof);
  assert.ok(rel !== '' && (rel === '..' || rel.startsWith(`..${sep}`) || proof === rel), 'proof output must be outside the immutable pack directory, including symlinked parents');
}

export function bindPackages(packDir) {
  const report = JSON.parse(readFileSync(join(packDir, 'pack-report.json'), 'utf8'));
  const names = ['core', 'tokens', 'web'].map((name) => `@moabualruz/rice-ui-${name}`);
  const packages = names.map((name) => {
    const matches = report.packages.filter((entry) => entry.name === name);
    assert.equal(matches.length, 1, `${name}: expected exactly one packed package`);
    const entry = matches[0];
    assert.match(entry.version, /^\d+\.\d+\.\d+(?:-[\w.-]+)?$/, `${name}: invalid version`);
    assert.match(entry.filename, /^[a-zA-Z0-9_.-]+\.tgz$/, `${name}: unsafe tarball filename`);
    assert.match(entry.sha256, /^[a-f0-9]{64}$/, `${name}: invalid SHA256`);
    assert.match(entry.integrity, /^sha512-[a-zA-Z0-9+/]+={0,2}$/, `${name}: invalid integrity`);
    const path = resolve(packDir, entry.filename);
    assert.ok(lstatSync(path).isFile() && !lstatSync(path).isSymbolicLink(), `${name}: tarball must be a real file`);
    const bytes = readFileSync(path);
    assert.equal(sha256(bytes), entry.sha256, `${name}: tarball SHA256 mismatch`);
    assert.equal(`sha512-${createHash('sha512').update(bytes).digest('base64')}`, entry.integrity, `${name}: tarball integrity mismatch`);
    return {
      name,
      version: entry.version,
      filename: entry.filename,
      sha256: entry.sha256,
      integrity: entry.integrity,
      path,
    };
  });
  assert.equal(new Set(packages.map((entry) => entry.version)).size, 1, 'packed packages must have one version');
  return {
    packages,
    reportSha256: sha256(readFileSync(join(packDir, 'pack-report.json'))),
  };
}

export function assertInstalled(dir, binding) {
  const lock = JSON.parse(readFileSync(join(dir, 'package-lock.json'), 'utf8'));
  const walk = (parent) => {
    for (const entry of readdirSync(parent, { withFileTypes: true })) {
      if (entry.name === '.bin') continue;
      const path = join(parent, entry.name);
      assert.ok(!entry.isSymbolicLink(), `borrowed dependency symlink: ${path}`);
      if (entry.isDirectory()) walk(path);
    }
  };
  walk(join(dir, 'node_modules'));
  for (const entry of binding.packages) {
    const installed = JSON.parse(readFileSync(join(dir, 'node_modules', entry.name, 'package.json'), 'utf8'));
    assert.equal(installed.version, entry.version, `${entry.name}: installed version mismatch`);
    assert.equal(lock.packages[`node_modules/${entry.name}`]?.integrity, entry.integrity, `${entry.name}: installed integrity mismatch`);
    assert.equal(Object.keys(lock.packages).filter((path) => path.endsWith(`node_modules/${entry.name}`)).length, 1, `${entry.name}: duplicate installed copy`);
  }
  return { lockSha256: sha256(readFileSync(join(dir, 'package-lock.json'))) };
}

export function assertStaticHtml(html) {
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  assert.ok(scripts.length > 0, 'missing external entry script');
  for (const [, attributes, body] of scripts) {
    assert.match(attributes, /\bsrc="\.\/assets\/[^"/]+-[\w-]{8,}\.js"/, 'entry scripts must be relative hashed assets');
    assert.equal(body.trim(), '', 'inline scripts are forbidden');
  }
  assert.match(html, /rel="stylesheet"[^>]*href="\.\/assets\/[^"/]+-[\w-]{8,}\.css"/, 'external extracted CSS is required');
  assert.doesNotMatch(html, /<style\b|\sstyle=|\son\w+=|(?:src|href)="(?:\/|data:|https?:)/i, 'inline or off-origin assets are forbidden');
}

export function assertPositiveObservation(observation) {
  assert.deepEqual(observation.violations, [], 'unexpected CSP violations');
  assert.deepEqual(observation.styles, [], 'unqualified inline style producers');
  assert.equal(observation.pressableStyle, false, 'React Aria pressable stylesheet was injected');
}

export function assertNegativeObservation(observation) {
  assert.ok(observation.violations.length > 0, 'negative control did not enforce CSP');
  assert.ok(
    observation.violations.every((entry) => entry.directive === 'style-src-elem' && entry.blocked === 'inline' && entry.policy === CSP && entry.disposition === 'enforce'),
    'negative control emitted an unexpected violation',
  );
  assert.equal(observation.pressableStyle, true, 'negative control did not install the React Aria pressable stylesheet');
  assert.equal(observation.pressableRules, 0, 'CSP allowed the injected stylesheet');
}
