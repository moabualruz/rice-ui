import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { scanDirs, scanSource, stripComments } from './check-conventions.mjs';

const rules = (source) => scanSource(source).findings.map((f) => f.rule);
const script = fileURLToPath(new URL('./check-conventions.mjs', import.meta.url));

test('color literals are found, token references and transparent are not', () => {
  for (const bad of [
    "color: '#fff'",
    "color: '#1a2B3c'",
    "backgroundColor: 'rgb(0, 0, 0)'",
    "fill: 'rgba(1,2,3,0.5)'",
    "color: 'oklch(0.5 0 0)'",
    "color: 'white'",
    "borderColor: 'hsl(10 20% 30%)'",
  ]) {
    assert.deepEqual(rules(bad), ['color-literal'], bad);
  }
  for (const ok of ['color: t.fg', "color: 'transparent'", "href: '#i-check'", "color: 'currentColor'"]) assert.deepEqual(rules(ok), [], ok);
  // A known limit: a sprite id that happens to be valid hex reads as a color; exempt it with a reason.
  assert.deepEqual(rules("href: '#add'"), ['color-literal']);
});

test('shorthands that StyleX drops are found, their longhands are not', () => {
  for (const bad of [
    'border: 0',
    "border: '1px solid'",
    'list: { gap: 0, borderInlineStart: `2px solid ${t.border}`, margin: 0 }',
    "borderBlockEnd: 'none'",
    "background: 'none'",
    "animation: 'x 1s'",
  ]) {
    assert.deepEqual(rules(bad), ['dropped-shorthand'], bad);
  }
  for (const ok of ["borderBlockEndWidth: '1px'", 'borderColor: t.border', 'backgroundColor: t.surface', "animationName: 'x'", "font: 'inherit'", 'border: string;'])
    assert.deepEqual(rules(ok), [], ok);
});

test('dangerouslySetInnerHTML is found', () => {
  assert.deepEqual(rules('<div dangerouslySetInnerHTML={{ __html: x }} />'), ['inner-html']);
});

test('physical style properties are found, logical ones are not', () => {
  for (const bad of ['marginLeft: 4', 'paddingRight: t.sp4', "borderLeftWidth: '1px'", 'left: 0', "right: '0'", "textAlign: 'left'", 'borderTopLeftRadius: 3', "float: 'left'"]) {
    assert.deepEqual(rules(bad), ['physical-property'], bad);
  }
  for (const ok of [
    'marginInlineStart: 4',
    'paddingInline: t.sp4',
    "textAlign: 'center'",
    'insetInlineStart: 0',
    "textAlign: 'start'",
    'borderStartStartRadius: 3',
    'marginHorizontal: 2',
  ])
    assert.deepEqual(rules(ok), [], ok);
});

test('hard-coded labels are found: JSX text and accessible-name attributes; props and defaults are not', () => {
  for (const bad of [
    '<button>Save</button>',
    '<Text>No rows</Text>',
    '<div aria-label="Keyboard shortcuts" />',
    '<Pressable accessibilityLabel="Close dialog" />',
    '<img alt="chart" />',
    '<Button title="Retry" />',
  ]) {
    assert.deepEqual(rules(bad), ['hard-coded-label'], bad);
  }
  for (const ok of [
    '<button>{label}</button>',
    '<div aria-label={label} />',
    "export function F({ label = 'Loading' }: { label?: string }) {",
    'const a = <T,>(x: T) => x;',
    'f<string>(x).then((y) => y > 2 && z < 3)',
    'const h = () => createHelper<typeof f, T>();',
    '<span aria-hidden="true">{glyph}</span>',
    '<Icon name="i-x" />',
  ]) {
    assert.deepEqual(rules(ok), [], ok);
  }
});

test('comments are ignored and keep their line numbers', () => {
  const source = ['// color: #ffffff in a comment', '/* marginLeft: 3', '   <b>Words</b> */', 'const url = "https://example.test/a";', "color: '#abcdef'"].join('\n');
  assert.equal(stripComments(source).split('\n').length, 5);
  const { findings } = scanSource(source, 'f.ts');
  assert.deepEqual(
    findings.map((f) => [f.line, f.rule]),
    [[5, 'color-literal']],
  );
});

test('a convention-ok comment with a reason exempts a line (same line or the line above) and is counted', () => {
  const same = scanSource("color: '#fff' // convention-ok: the brand mark is a fixed asset");
  assert.equal(same.findings.length, 0);
  assert.equal(same.exempt[0].reason, 'the brand mark is a fixed asset');
  const above = scanSource("// convention-ok: legacy sprite\ncolor: '#fff'");
  assert.equal(above.findings.length, 0);
  assert.equal(above.exempt.length, 1);
  const noReason = scanSource("color: '#fff' // convention-ok:");
  assert.equal(noReason.findings.length, 1);
});

test('the scan skips tests, stories and specs, and the CLI reports findings with exit 1 and a clean tree with 0', () => {
  const root = mkdtempSync(join(tmpdir(), 'conventions-'));
  try {
    mkdirSync(join(root, 'src'), { recursive: true });
    writeFileSync(join(root, 'src/Good.tsx'), 'export const a = <b>{x}</b>;\n');
    writeFileSync(join(root, 'src/Good.test.tsx'), "const c = '#ffffff'; <b>Words</b>;\n");
    writeFileSync(join(root, 'src/Good.stories.tsx'), "const c = '#ffffff';\n");
    const clean = scanDirs(root, ['src']);
    assert.equal(clean.files, 1);
    assert.equal(spawnSync(process.execPath, [script, '--root', root, 'src'], { encoding: 'utf8' }).status, 0);

    writeFileSync(join(root, 'src/Bad.tsx'), "export const s = { color: '#fff', marginLeft: 3 };\n");
    const run = spawnSync(process.execPath, [script, '--root', root, 'src'], { encoding: 'utf8' });
    assert.equal(run.status, 1);
    assert.match(run.stderr, /src\/Bad\.tsx:1: color-literal/);
    assert.match(run.stderr, /src\/Bad\.tsx:1: physical-property/);

    assert.equal(spawnSync(process.execPath, [script, '--root', root, 'missing'], { encoding: 'utf8' }).status, 2);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the repository sources are clean', () => {
  const run = spawnSync(process.execPath, [script], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
});
