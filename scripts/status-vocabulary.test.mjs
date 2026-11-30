import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

// The status and freshness vocabulary (ticket rice-ui-v1/19) is shared infrastructure: it must not name a product's
// vocabulary. Tone names beyond the shared set, kind icons and level thresholds are props. This test reads the
// source of the vocabulary in core, web and native, strips comments (comments may cite the research rows), and fails
// when an import path or a word of code names a product or a product concept.
const root = fileURLToPath(new URL('..', import.meta.url));

const FILES = [
  'packages/core/src/status.ts',
  'packages/core/src/status-views.ts',
  ...readdirSync(join(root, 'packages/web/src/status'))
    .filter((f) => /\.(ts|tsx)$/.test(f) && !/\.(test|stories)\./.test(f))
    .map((f) => `packages/web/src/status/${f}`),
  ...readdirSync(join(root, 'packages/native/src/status'))
    .filter((f) => /\.(ts|tsx)$/.test(f) && !/\.test\./.test(f))
    .map((f) => `packages/native/src/status/${f}`),
];

// Product names and the product concepts the research names (work items, claims, runners, generations, bindings).
export const PRODUCT_TERMS = [
  'observe',
  'catalog',
  'review',
  'rice edit',
  'rice index',
  'curaos',
  'frontier',
  'runner',
  'claim',
  'generation',
  'binding',
  'pull request',
  'merge request',
  'commit',
  'repository',
];
// Imports are limited to the vocabulary's own foundations: the platform, the tokens, the status model, and the kit's
// component contracts, i18n words and React Aria behavior (docs/STANDARD.md, docs/i18n.md).
export const ALLOWED_IMPORT =
  /^(react|react-native|react-native-svg|react-aria-components|@stylexjs\/stylex|@moabualruz\/rice-ui-(core\/(status|contracts|i18n)|tokens\/(tokens\.stylex|tones))|\.{1,2}\/.*)$/;

const stripComments = (source) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');

export function violations(file, source) {
  const code = stripComments(source);
  const found = [];
  for (const m of code.matchAll(/(?:from|import)\s+['"]([^'"]+)['"]/g))
    if (!ALLOWED_IMPORT.test(m[1])) found.push(`${file}: import ${m[1]} is outside the vocabulary's foundations`);
  const lowered = code.toLowerCase();
  for (const term of PRODUCT_TERMS) if (new RegExp(`\\b${term.replace(' ', '\\s')}s?\\b`, 'i').test(lowered)) found.push(`${file}: product term "${term}"`);
  return found;
}

test('the vocabulary names no product term and imports only its foundations', () => {
  assert.ok(FILES.length >= 18, `expected the core, web and native vocabulary files, found ${FILES.length}`);
  const problems = FILES.flatMap((f) => violations(relative(root, join(root, f)), readFileSync(join(root, f), 'utf8')));
  assert.deepEqual(problems, []);
});

test('negative control: a product term or a foreign import is found', () => {
  const found = violations('x.ts', "import { Tile } from '@moabualruz/rice-observe-ui';\nconst frontier = 'Runner pool';");
  assert.ok(found.includes("x.ts: import @moabualruz/rice-observe-ui is outside the vocabulary's foundations"), found.join('\n'));
  assert.ok(found.includes('x.ts: product term "frontier"'), found.join('\n'));
  assert.ok(found.includes('x.ts: product term "runner"'), found.join('\n'));
  assert.deepEqual(violations('y.ts', "// the runner claim is cited in a comment only\nimport { x } from './x';"), []);
});
