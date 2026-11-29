import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { DESIGN, readFrom, riceResolver } from '../scripts/gen-tokens.ts';
import { withBrand } from './brand.ts';
import { css, flatten, type Json, type JsonObject, model, resolve, type Token } from './dtcg.ts';
import { type FigmaMapping, type FigmaVariablesResponse, fromFigmaVariables, fromTokensStudio, slug } from './import.ts';

// Fixtures only; no test reaches the network.
const fixture = (path: string) => JSON.parse(readFileSync(join(import.meta.dirname, '../fixtures', path), 'utf8'));
const figma: FigmaVariablesResponse = fixture('figma/variables-local.json');
const mapping: FigmaMapping = fixture('figma/mapping.json');

describe('Figma Variables export to DTCG', () => {
  const tree = fromFigmaVariables(figma, mapping);
  const tokens = flatten(tree);
  const value = (path: string) => css(tokens.get(path) as Token);

  test('colors, aliases, dimensions, font families and weights convert; mapped modes land under the palettes', () => {
    expect(value('primitives.blue.500')).toBe('#4255ff');
    expect(value('primitives.veil')).toBe('rgba(20, 27, 39, 0.6)');
    expect(value('palette.light.accent')).toBe('#4255ff');
    expect(value('palette.light.bg')).toBe('#ffffff');
    expect(value('palette.dark.bg')).toBe('#222d41');
    expect(value('r-action-radius')).toBe('8px');
    expect(value('font.display')).toBe('Unbounded');
    expect(value('weight.strong')).toBe('600');
    expect(value('ratio')).toBe('1.5');
    expect(((tree.primitives as JsonObject).blue as JsonObject)['500']).toMatchObject({
      $description: 'Brand blue',
      $extensions: { 'com.figma': { variableId: 'VariableID:1:1', collection: 'Primitives', mode: 'Value' } },
    });
  });

  test('the imported palette drives a rice brand overlay end to end', () => {
    const resolver = withBrand(riceResolver(), 'figma', [tree]);
    const read = readFrom(DESIGN);
    const light = resolve(resolver, read, { brand: 'figma', mode: 'light' });
    expect(css(light.get('accent') as Token)).toBe('#4255ff');
    expect(css(model(resolver, read, { brand: 'figma' }).modes.terminal.dark.bg)).toBe('#222d41');
  });

  test('unsupported or broken input throws and names the variable', () => {
    const variables = figma.meta.variables;
    const withVariable = (v: JsonObject): FigmaVariablesResponse => ({ meta: { ...figma.meta, variables: { ...variables, x: v as never } } });
    const base = { id: 'x', variableCollectionId: 'VariableCollectionId:3:0', scopes: ['ALL_SCOPES'] };
    expect(() => fromFigmaVariables(withVariable({ ...base, name: 'Flag', resolvedType: 'BOOLEAN', valuesByMode: { '3:0': true } }))).toThrow(
      /Shape\/Default\/Flag is a BOOLEAN variable/,
    );
    expect(() => fromFigmaVariables(withVariable({ ...base, name: 'Label', resolvedType: 'STRING', valuesByMode: { '3:0': 'x' } }))).toThrow(/without the FONT_FAMILY scope/);
    expect(() => fromFigmaVariables(withVariable({ ...base, name: 'Gone', resolvedType: 'COLOR', valuesByMode: { '3:0': { type: 'VARIABLE_ALIAS', id: 'remote' } } }))).toThrow(
      /not in the export/,
    );
    expect(() => fromFigmaVariables(withVariable({ ...base, name: 'Empty', resolvedType: 'FLOAT', valuesByMode: {} }))).toThrow(/has no value/);
    expect(() => fromFigmaVariables(withVariable({ ...base, name: 'Ratio', resolvedType: 'FLOAT', valuesByMode: { '3:0': 1 } }))).toThrow(/two tokens map to ratio/);
    expect(() => fromFigmaVariables(withVariable({ ...base, name: 'Bad', variableCollectionId: 'nope', resolvedType: 'FLOAT', valuesByMode: {} }))).toThrow(/unknown collection/);
    expect(() => fromFigmaVariables(figma, { modes: { Missing: {} } })).toThrow(/collection "Missing"/);
    expect(() => fromFigmaVariables(figma, { modes: { Color: { Dim: [] } } })).toThrow(/no mode "Dim"/);
    expect(() => fromFigmaVariables(figma, { sources: ['Nope'] })).toThrow(/collection "Nope"/);
    expect((flatten(tree).get('primitives.blue.500') as Token).source).toBe(true);
    expect(() => fromFigmaVariables({ meta: {} } as never)).toThrow(/not a GET variables\/local response/);
  });

  test('names become lower case dash separated DTCG names', () => {
    expect(slug('Blue 500')).toBe('blue-500');
    expect(slug('rActionRadius')).toBe('r-action-radius');
    expect(slug(' {Weird}.$Name ')).toBe('weird-name');
  });
});

describe('Tokens Studio file to DTCG', () => {
  const { sets, resolver } = fromTokensStudio(fixture('tokens-studio/tokens.json'));

  test('legacy and DTCG sets convert, and the themes become a resolver with the source sets as base', () => {
    expect(Object.keys(sets)).toEqual(['core', 'light', 'dark']);
    expect(resolver).toEqual({
      version: '2025.10',
      sets: { base: { sources: [{ $ref: 'core.tokens.json' }] } },
      modifiers: { mode: { contexts: { light: [{ $ref: 'light.tokens.json' }], dark: [{ $ref: 'dark.tokens.json' }] }, default: 'light' } },
      resolutionOrder: [{ $ref: '#/sets/base' }, { $ref: '#/modifiers/mode' }],
    });
    const read = (ref: string): Json => sets[ref.replace('.tokens.json', '')];
    const dark = resolve(resolver, read, { mode: 'dark' });
    expect(css(dark.get('bg') as Token)).toBe('#222d41');
    expect(css(resolve(resolver, read).get('bg') as Token)).toBe('#ffffff');
    const core = resolve(resolver, read);
    expect(css(core.get('radius-action') as Token)).toBe('8px');
    expect(css(core.get('radius-field') as Token)).toBe('12px');
    expect(css(core.get('font-display') as Token)).toBe('Unbounded, Poppins');
    expect(css(core.get('font-strong') as Token)).toBe('600');
    expect(css(core.get('leading') as Token)).toBe('1.5');
    expect(css(core.get('elevation') as Token)).toBe('0 2px 4px rgba(0, 0, 0, 0.149)');
  });

  test('a file without themes becomes one set in token set order', () => {
    const plain = fromTokensStudio({ a: { x: { value: '#000', type: 'color' } }, b: { y: { value: 2, type: 'number' }, z: { value: '1rem', type: 'spacing' } } });
    expect(plain.resolver.resolutionOrder).toEqual([{ $ref: '#/sets/tokens' }]);
    expect(plain.resolver.sets?.tokens.sources).toEqual([{ $ref: 'a.tokens.json' }, { $ref: 'b.tokens.json' }]);
    expect(plain.sets.b).toEqual({ y: { $type: 'number', $value: 2 }, z: { $type: 'dimension', $value: { value: 1, unit: 'rem' } } });
  });

  test('unsupported tokens throw and name the token', () => {
    expect(() => fromTokensStudio({ s: { t: { value: { fontFamily: 'x' }, type: 'typography' } } })).toThrow(/s\.t has type typography/);
    expect(() => fromTokensStudio({ s: { t: { value: '{a} * 2', type: 'spacing' } } })).toThrow(/math or a partial reference/);
    expect(() => fromTokensStudio({ s: { t: { value: 'hsl(0, 0%, 0%)', type: 'color' } } })).toThrow(/not hex or rgb/);
    expect(() => fromTokensStudio({ s: { t: { value: '1em', type: 'spacing' } } })).toThrow(/not px, rem or a number/);
    expect(() => fromTokensStudio({ s: { t: { value: 'tall', type: 'lineHeights' } } })).toThrow(/not a number/);
    expect(() => fromTokensStudio({ s: { t: { value: [1], type: 'boxShadow' } } })).toThrow(/shadow 0 is not an object/);
    expect(() => fromTokensStudio({ s: { t: 1 } })).toThrow(/neither a group nor a token/);
    expect(() => fromTokensStudio({ $metadata: { tokenSetOrder: ['gone'] } })).toThrow(/set gone is missing/);
  });
});
