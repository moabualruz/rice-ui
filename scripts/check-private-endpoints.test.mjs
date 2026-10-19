import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = join(dirname(fileURLToPath(import.meta.url)), 'check-private-endpoints.mjs');
// Every planted literal is built at run time, so this file stays clean for the guard it tests.
const ip = (...octets) => octets.join('.');
const tailnet = ip(100, 77, 1, 2);
const host = ['mkh', 'pc'].join('-');
const vault = ['kv', 'homelab'].join('/') + '/rice/token';
const home = ['', 'Users', 'mkh', 'work'].join('/');

function repo(files) {
  const dir = mkdtempSync(join(tmpdir(), 'rice-private-endpoints-test-'));
  const git = (...args) => spawnSync('git', ['-C', dir, '-c', 'user.email=t@example.invalid', '-c', 'user.name=t', ...args], { encoding: 'utf8' });
  git('init', '-q');
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  git('add', '-A');
  return { dir, done: () => rmSync(dir, { recursive: true, force: true }) };
}

function guard(files, args = ['--no-pack']) {
  const r = repo(files);
  try {
    const run = spawnSync(process.execPath, [script, '--root', r.dir, ...args], { encoding: 'utf8' });
    return { status: run.status, out: `${run.stdout}${run.stderr}` };
  } finally {
    r.done();
  }
}

function tgz(dir, name, files) {
  const stage = join(dir, `${name}-stage`);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(stage, path)), { recursive: true });
    writeFileSync(join(stage, path), content);
  }
  const made = spawnSync('tar', ['-czf', join(dir, name), '-C', stage, '.'], { encoding: 'utf8' });
  assert.equal(made.status, 0, made.stderr);
  rmSync(stage, { recursive: true, force: true });
}

const plants = {
  'a tailnet address with a port': [`registry=http://${tailnet}:8081/repository/npm-group/`, 'tailnet-address'],
  'a tailnet address followed by a URL path and no port': [`url: http://${tailnet}/repository/npm-group/x`, 'tailnet-address'],
  'a tailnet address followed by a numeric URL path': [`url: http://${tailnet}/2024/x`, 'tailnet-address'],
  'a bare tailnet address': [`host ${tailnet}`, 'tailnet-address'],
  'a tailnet address closing a JSON string': [`{"registry":"${tailnet}"}`, 'tailnet-address'],
  'the lowest tailnet address': [ip(100, 64, 0, 0), 'tailnet-address'],
  'the highest tailnet address': [ip(100, 127, 255, 255), 'tailnet-address'],
  'a tailnet host with a /32 prefix': [`allow ${tailnet}/32`, 'tailnet-address'],
  'a tailnet host with host bits under a /24 prefix': [`route ${tailnet}/24`, 'tailnet-address'],
  'a tailnet host followed by a short numeric URL path': [`ssh://${tailnet}/22`, 'tailnet-address'],
  'a tailnet host followed by a one digit URL path': [`http://${tailnet}/8`, 'tailnet-address'],
  'a homelab hostname': [`runner ${host}`, 'homelab-hostname'],
  'a homelab hostname with a suffix': [`channel ${host}-pool`, 'homelab-hostname'],
  'a tailscale name': [['box.tail1234', 'ts', 'net'].join('.'), 'homelab-hostname'],
  'a vault path': [`openbao ${vault}`, 'vault-path'],
  'an owner home path': [`cd ${home}`, 'local-user-path'],
};

for (const [name, [line, label]] of Object.entries(plants)) {
  test(`RED plant in a tracked file: ${name}`, () => {
    const r = guard({ 'docs/note.md': `fine\n${line}\n` });
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, new RegExp(`\\(${label}\\): docs/note.md:2`));
  });
}

test('RED plant inside a tracked archive is found, with its member path', () => {
  const r = repo({ 'README.md': 'clean\n' });
  try {
    tgz(r.dir, 'vendor.tgz', { 'package/package.json': JSON.stringify({ publishConfig: { registry: `http://${tailnet}:8081/repository/npm-hosted/` } }) });
    spawnSync('git', ['-C', r.dir, 'add', '-A']);
    const run = spawnSync(process.execPath, [script, '--root', r.dir, '--no-pack'], { encoding: 'utf8' });
    assert.equal(run.status, 1, run.stderr);
    assert.match(run.stderr, /vendor\.tgz!package\/package\.json:1/);
    assert.match(run.stderr, /tailnet-address/);
  } finally {
    r.done();
  }
});

test('RED plant inside an archive nested in an archive is found', () => {
  const r = repo({ 'README.md': 'clean\n' });
  try {
    tgz(r.dir, 'inner.tgz', { 'package/notes.txt': `host ${host}\n` });
    spawnSync('tar', ['-czf', join(r.dir, 'outer.tgz'), '-C', r.dir, 'inner.tgz']);
    rmSync(join(r.dir, 'inner.tgz'));
    spawnSync('git', ['-C', r.dir, 'add', '-A']);
    const run = spawnSync(process.execPath, [script, '--root', r.dir, '--no-pack'], { encoding: 'utf8' });
    assert.equal(run.status, 1, run.stderr);
    assert.match(run.stderr, /outer\.tgz!inner\.tgz!package\/notes\.txt:1/);
  } finally {
    r.done();
  }
});

test('an unreadable tracked archive fails closed instead of reading as clean', () => {
  const r = guard({ 'broken.tgz': 'this is not a gzip stream\n' });
  assert.equal(r.status, 2, r.out);
  assert.match(r.out, /unscannable.*broken\.tgz/);
});

// The plant exists only in the tarball: the tracked tree is clean, and a prepack script writes the literal from fragments.
function packedRepo(extraManifest = {}) {
  const generated = "require('node:fs').writeFileSync('generated.txt', ['100','77','1','2'].join('.') + '\\n')";
  return {
    'package.json': JSON.stringify({ name: 'root', private: true, workspaces: ['packages/*'] }),
    'packages/lib/package.json': JSON.stringify({
      name: '@example/lib',
      version: '1.0.0',
      files: ['index.js', 'generated.txt'],
      scripts: { prepack: `node -e "${generated}"` },
      ...extraManifest,
    }),
    'packages/lib/index.js': 'export const x = 1;\n',
    '.gitignore': 'generated.txt\n',
  };
}

test('RED plant that exists only inside the packed tarball fails the pack scan', () => {
  const clean = guard(packedRepo(), ['--no-pack']);
  assert.equal(clean.status, 0, `the tracked tree must be clean: ${clean.out}`);
  const r = guard(packedRepo(), []);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /tarball example-lib-1\.0\.0\.tgz!package\/generated\.txt:1/);
});

test('a packed manifest with a private publishConfig registry fails the pack scan', () => {
  const files = packedRepo({ scripts: {}, files: ['index.js'] });
  const pkg = JSON.parse(files['packages/lib/package.json']);
  pkg.publishConfig = { registry: `http://${tailnet}:8081/repository/npm-hosted/` };
  files['packages/lib/package.json'] = JSON.stringify(pkg);
  const r = guard(files, []);
  assert.equal(r.status, 1, r.out);
  assert.match(r.out, /tarball example-lib-1\.0\.0\.tgz!package\/package\.json/);
});

test('a clean package passes the pack scan, and a failed pack is not read as clean', () => {
  const ok = guard(packedRepo({ scripts: {}, files: ['index.js'] }), []);
  assert.equal(ok.status, 0, ok.out);
  assert.match(ok.out, /tracked files, archives and packed tarballs/);
  const broken = guard(packedRepo({ scripts: { prepack: 'node -e "process.exit(3)"' } }), []);
  assert.equal(broken.status, 2, broken.out);
  assert.match(broken.out, /unscannable/);
});

const quiet = {
  'just below the tailnet range': ip(100, 63, 255, 255),
  'just above the tailnet range': ip(100, 128, 0, 1),
  'the carrier-grade CIDR literal': `${ip(100, 64, 0, 0)}/10`,
  'a CIDR literal in prose': `route ${ip(100, 77, 0, 0)}/16, then stop`,
  'documentation range 192.0.2.0/24': `http://${ip(192, 0, 2, 10)}:8081/repository/npm-group/`,
  'documentation range 198.51.100.0/24': `http://${ip(198, 51, 100, 7)}/repository/npm-group/`,
  'documentation range 203.0.113.0/24': `http://${ip(203, 0, 113, 9)}/x`,
  'a longer first octet': ip(1100, 77, 1, 2),
  'a dotted version before the octets': `v1.${ip(100, 77, 1, 2)}`,
  'a longer last octet': ip(100, 77, 1, 2) + '345',
  'another user home path': '/Users/mkhalid/work',
  'an example vault path': 'kv/example/rice/token',
  'the word hostname': 'a hostname and a host',
};

for (const [name, line] of Object.entries(quiet)) {
  test(`boundary stays quiet: ${name}`, () => {
    const r = guard({ 'docs/note.md': `${line}\n` });
    assert.equal(r.status, 0, r.out);
  });
}

test('an exempt path is quiet while the same literal elsewhere is not', () => {
  const rules = join(mkdtempSync(join(tmpdir(), 'rice-private-rules-')), 'rules.txt');
  writeFileSync(rules, `vault-path\t(?<![a-z0-9])${vault.slice(0, 11)}\nexempt\tevidence/**\tmeasured records\n`);
  const run = (files) => {
    const r = repo(files);
    try {
      const out = spawnSync(process.execPath, [script, '--root', r.dir, '--rules', rules, '--no-pack'], { encoding: 'utf8' });
      return { status: out.status, out: `${out.stdout}${out.stderr}` };
    } finally {
      r.done();
    }
  };
  assert.equal(run({ 'evidence/a/b.json': `${vault}\n` }).status, 0);
  assert.equal(run({ 'evidence/a/b.json': `${vault}\n`, 'docs/c.md': `${vault}\n` }).status, 1);
  rmSync(dirname(rules), { recursive: true, force: true });
});

test('a rule file without a reason on an exemption is refused', () => {
  const dir = mkdtempSync(join(tmpdir(), 'rice-private-rules-'));
  const rules = join(dir, 'rules.txt');
  writeFileSync(rules, 'vault-path\tkv/x\nexempt\tdocs/**\n');
  const r = repo({ 'a.md': 'x\n' });
  try {
    const out = spawnSync(process.execPath, [script, '--root', r.dir, '--rules', rules, '--no-pack'], { encoding: 'utf8' });
    assert.equal(out.status, 2);
    assert.match(out.stderr, /needs a reason/);
  } finally {
    r.done();
    rmSync(dir, { recursive: true, force: true });
  }
});
