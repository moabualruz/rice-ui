import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import * as stylex from '@stylexjs/stylex';
import { expect, test } from 'vitest';

// Importing StyleX makes its Babel step compile and reprint this file, which moves lines. A stack
// trace (and every coverage line number, which rides the same map) names the right source line only
// if that step hands Vite a source map.
const styles = stylex.create({
  box: {
    color: 'red',
    padding: 4,
  },
});

test('a stack trace from a StyleX-compiled file names the source line it was thrown on', () => {
  expect(styles.box).toBeTruthy();

  const stack = new Error('origin').stack ?? ''; // stack-origin
  const lines = readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n');
  const origin = lines.findIndex((l) => l.trimEnd().endsWith('// stack-origin')) + 1;

  expect(stack).toContain(`sourcemap.test.ts:${origin}:`);
});
