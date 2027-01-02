import { describe, expect, test } from 'vitest';

import { colorCss, css, flatten, type Json, type JsonObject, layers, merge, modifierInputs, plain, type ResolverDocument, resolve, type Token } from './dtcg.ts';

const files: Record<string, JsonObject> = {
  'base.json': {
    color: { $type: 'color', ink: { $value: { colorSpace: 'srgb', components: [0, 0, 0] } }, paper: { $value: { colorSpace: 'oklch', components: [1, 0, 0] } } },
    space: { $type: 'dimension', $extensions: { 'dev.rice-ui': { source: true } }, s: { $value: { value: 4, unit: 'px' } } },
    gap: { $value: '{space.s}' },
  },
  'light.json': { fg: { $value: '{color.ink}' } },
  'dark.json': { fg: { $value: '{color.paper}' } },
};
const read = (ref: string): Json => {
  if (!(ref in files)) throw new Error(`no file ${ref}`);
  return files[ref];
};
const resolver: ResolverDocument = {
  version: '2025.10',
  sets: { base: { sources: [{ $ref: 'base.json' }] } },
  modifiers: { mode: { contexts: { light: [{ $ref: 'light.json' }], dark: [{ $ref: 'dark.json' }, { extra: { $type: 'number', $value: 2 } }] }, default: 'light' } },
  resolutionOrder: [{ $ref: '#/sets/base' }, { $ref: '#/modifiers/mode' }],
};
const token = (type: string, value: Json, extensions: JsonObject = {}): Token => ({ path: ['x', 'y'], name: 'x-y', type, value, extensions, source: false });

describe('the resolver module', () => {
  test('applies sets then the selected modifier context, later sources winning, and drops source groups', () => {
    const light = resolve(resolver, read);
    expect([...light.keys()]).toEqual(['color-ink', 'color-paper', 'gap', 'fg']);
    expect(css(light.get('fg') as Token)).toBe('#000000');
    expect(css(light.get('gap') as Token)).toBe('4px');
    const dark = resolve(resolver, read, { mode: 'dark' });
    expect(css(dark.get('fg') as Token)).toBe('oklch(1 0 0)');
    expect(plain(dark.get('extra') as Token)).toBe(2);
  });

  test('inputs are validated: unknown modifiers, unknown contexts and missing defaults throw', () => {
    expect(() => modifierInputs(resolver, { size: 'x' })).toThrow(/unknown modifier "size"/);
    expect(() => modifierInputs(resolver, { mode: 'dim' })).toThrow(/no context "dim"/);
    const noDefault = { ...resolver, modifiers: { mode: { contexts: { light: [] } } } };
    expect(() => modifierInputs(noDefault, {})).toThrow(/no default/);
    expect(() => layers({ ...resolver, version: '2024' }, read)).toThrow(/not 2025.10/);
    expect(() => layers({ ...resolver, resolutionOrder: [{ $ref: '#/sets/none' }] }, read)).toThrow(/no set "none"/);
    expect(() => layers({ ...resolver, resolutionOrder: [{ $ref: '#/modifiers/none' }] }, read)).toThrow(/no modifier "none"/);
    expect(() => layers({ ...resolver, resolutionOrder: [{ $ref: 'other.json' }] }, read)).toThrow(/not a set or modifier/);
    expect(() => layers({ ...resolver, sets: { base: { sources: [{ $ref: 'list.json' }] } } }, () => [1])).toThrow(/not a token document/);
  });

  test('merge replaces whole tokens and merges groups', () => {
    expect(merge({ a: { b: { $value: 1, $type: 'number' } }, $schema: 'x' }, { a: { c: { $value: 2 } }, $schema: 'y' })).toEqual({
      a: { b: { $value: 1, $type: 'number' }, c: { $value: 2 } },
      $schema: 'x',
    });
    expect(merge({ t: { $value: { value: 1, unit: 'px' }, $type: 'dimension' } }, { t: { $value: { value: 2, unit: 'px' } } })).toEqual({
      t: { $value: { value: 2, unit: 'px' } },
    });
  });
});

describe('the format module', () => {
  test('aliases resolve through chains and inside composite values; JSON Pointers resolve into the tree', () => {
    const tokens = flatten({
      base: { $type: 'color', red: { $value: { colorSpace: 'srgb', components: [1, 0, 0] } } },
      alias: { $value: '{base.red}' },
      chain: { $value: '{alias}' },
      shadow: { $type: 'shadow', $value: { color: '{base.red}', offsetX: { value: 0, unit: 'px' }, offsetY: { value: 1, unit: 'px' }, blur: { value: 2, unit: 'px' } } },
      pointed: { $type: 'number', $value: { $ref: '#/base/red/$value/components/0' } },
      group: { $root: { $type: 'number', $value: 3 } },
    });
    expect(css(tokens.get('chain') as Token)).toBe('#ff0000');
    expect((tokens.get('chain') as Token).type).toBe('color');
    expect(css(tokens.get('shadow') as Token)).toBe('0 1px 2px #ff0000');
    expect(plain(tokens.get('pointed') as Token)).toBe(1);
    expect((tokens.get('group') as Token).name).toBe('group');
  });

  test('broken documents fail with the token path', () => {
    expect(() => flatten({ a: { $value: '{b}' } })).toThrow(/names no token/);
    expect(() => flatten({ a: { $value: '{b}' }, b: { $value: '{a}' } })).toThrow(/alias cycle/);
    expect(() => flatten({ a: { $value: 1 } })).toThrow(/a has no \$type/);
    expect(() => flatten({ a: 1 })).toThrow(/neither a group nor a token/);
    expect(() => flatten({ g: { $extends: '{h}' } })).toThrow(/\$extends/);
    expect(() => flatten({ a: { $type: 'number', $value: { $ref: 'other.json#/x' } } })).toThrow(/local JSON Pointers/);
    expect(() => flatten({ a: { $type: 'number', $value: { $ref: '#/nothing' } } })).toThrow(/does not resolve/);
  });

  test('values render for CSS and for React Native', () => {
    expect(colorCss({ colorSpace: 'oklch', components: [0.5, 0.1, 200], alpha: 0.25 })).toBe('oklch(0.5 0.1 200 / 0.25)');
    expect(colorCss({ colorSpace: 'srgb', components: [1, 0.5, 0], alpha: 0.5 })).toBe('rgba(255, 128, 0, 0.5)');
    expect(() => colorCss({ colorSpace: 'display-p3', components: [1, 0, 0] })).toThrow(/display-p3/);
    expect(() => colorCss({ colorSpace: 'srgb', components: ['none', 0, 0] })).toThrow(/none/);
    expect(() => colorCss('#fff')).toThrow(/not a color/);
    expect(css(token('dimension', { value: 1.5, unit: 'rem' }))).toBe('1.5rem');
    expect(plain(token('dimension', { value: 1.5, unit: 'rem' }))).toBe('1.5rem');
    expect(() => css(token('dimension', { value: 1, unit: 'em' }))).toThrow(/px or rem/);
    expect(plain(token('duration', { value: 0.2, unit: 's' }))).toBe(200);
    expect(css(token('number', 0.08, { unit: 'em' }))).toBe('0.08em');
    expect(plain(token('number', 0.08, { unit: 'em' }))).toBe('0.08em');
    expect(() => css(token('number', '1'))).toThrow(/not a number/);
    expect(css(token('fontWeight', 'semi-bold'))).toBe('600');
    expect(plain(token('fontWeight', 700))).toBe(700);
    expect(() => css(token('fontWeight', 'heavier'))).toThrow(/font weight/);
    expect(css(token('fontFamily', 'Noto Sans'))).toBe('"Noto Sans"');
    expect(css(token('fontFamily', ['Inter Variable', 'system-ui', 'sans-serif']))).toBe('"Inter Variable", system-ui, sans-serif');
    expect(() => css(token('fontFamily', [1]))).toThrow(/font family/);
    expect(css(token('cubicBezier', [0.2, 0, 0, 1]))).toBe('cubic-bezier(0.2, 0, 0, 1)');
    expect(() => css(token('cubicBezier', [1, 2]))).toThrow(/cubic bezier/);
    const shadow = {
      color: { colorSpace: 'srgb', components: [0, 0, 0] },
      offsetX: { value: 0, unit: 'px' },
      offsetY: { value: 0, unit: 'px' },
      blur: { value: 0, unit: 'px' },
      spread: { value: 1, unit: 'px' },
      inset: true,
    };
    expect(css(token('shadow', [shadow]))).toBe('inset 0 0 0 1px #000000');
    expect(() => css(token('shadow', [1]))).toThrow(/not a shadow/);
    expect(() => css(token('gradient', []))).toThrow(/does not generate/);
  });

  test('plain converts px dimensions and durations to numbers while rem stays a CSS string', () => {
    const px = token('dimension', { value: 4, unit: 'px' });
    expect(css(px)).toBe('4px');
    expect(plain(px)).toBe(4);
    const rem = token('dimension', { value: 2, unit: 'rem' });
    expect(css(rem)).toBe('2rem');
    expect(plain(rem)).toBe('2rem');
    const ms = token('duration', { value: 150, unit: 'ms' });
    expect(css(ms)).toBe('150ms');
    expect(plain(ms)).toBe(150);
    const s = token('duration', { value: 1.5, unit: 's' });
    expect(css(s)).toBe('1.5s');
    expect(plain(s)).toBe(1500);
  });

  test('plain leaves oklch and sRGB colors as their CSS strings', () => {
    const oklch = token('color', { colorSpace: 'oklch', components: [0.5, 0.1, 200], alpha: 0.25 });
    expect(css(oklch)).toBe('oklch(0.5 0.1 200 / 0.25)');
    expect(plain(oklch)).toBe('oklch(0.5 0.1 200 / 0.25)');
    const translucent = token('color', { colorSpace: 'srgb', components: [1, 0.5, 0], alpha: 0.5 });
    expect(css(translucent)).toBe('rgba(255, 128, 0, 0.5)');
    expect(plain(translucent)).toBe('rgba(255, 128, 0, 0.5)');
    const opaque = token('color', { colorSpace: 'srgb', components: [1, 0, 0] });
    expect(css(opaque)).toBe('#ff0000');
    expect(plain(opaque)).toBe('#ff0000');
  });
});
