import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as React from 'react';
import * as ts from 'typescript';
import { createProductClient } from '../src/client';
import { subscribe } from '../src/sse';

type UseItems = (baseUrl: string, fetch?: typeof globalThis.fetch) => { rows: unknown[]; live: string; error: string };

// The actual adoption fixture source, run with this package's React and SDK instead of its separate installed copies.
// The fixture is found from this file, not from the process working directory, so the tests run from any root.
const source = readFileSync(join(import.meta.dirname, '../../../fixtures/adoption/shared/useItems.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const fixtureExports: { useItems?: UseItems } = {};
new Function('require', 'exports', compiled)((name: string) => {
  if (name === 'react') return React;
  if (name === '@moabualruz/rice-ui-core') return { createProductClient, subscribe };
  throw new Error(`unexpected fixture dependency: ${name}`);
}, fixtureExports);
if (!fixtureExports.useItems) throw new Error('actual fixture hook missing');

export const useItems: UseItems = fixtureExports.useItems;
