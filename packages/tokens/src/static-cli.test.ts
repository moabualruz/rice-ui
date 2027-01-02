import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { main } from './cli.ts';
import { staticCss } from './static-css.ts';

const root = mkdtempSync(join(tmpdir(), 'rice-static-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));

test.each(['aurora', 'docs-aqua', 'atlas', 'graphite'] as const)('static %s writes just the standalone sheet', (skin) => {
  const dir = join(root, skin);
  const file = `${skin}.static.css`;
  expect(main(['static', skin, '--out', dir], () => {})).toBe(0);
  expect(readdirSync(dir)).toEqual([file]);
  expect(readFileSync(join(dir, file), 'utf8')).toBe(staticCss(skin));
});

test('static does not accept app presets, paths or brand options', () => {
  const dir = join(root, 'invalid');
  for (const name of ['aqua', 'airfvr', '../atlas', 'constructor']) {
    expect(() => main(['static', name, '--out', dir])).toThrow('expected one of');
  }
  for (const args of [['--out'], ['--out', '--strict']]) expect(() => main(['static', 'atlas', ...args])).toThrow('--out needs a value');
  for (const args of [
    ['--only', 'css'],
    ['--out', ' '],
    ['--out', dir, '--only', 'css'],
    ['--out', dir, '--out', dir],
  ]) {
    expect(() => main(['static', 'atlas', ...args])).toThrow('only --out');
  }
  expect(readdirSync(root)).not.toContain('invalid');
});

test('both static entry points ship declarations and JavaScript through dist', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  expect(pkg.files).toEqual(expect.arrayContaining(['dist', 'NOTICE', 'LICENSE']));
  for (const name of ['static-css', 'static-skins']) {
    expect(pkg.exports[`./${name}`]).toEqual({ types: `./dist/${name}.d.ts`, default: `./dist/${name}.js` });
  }
});
