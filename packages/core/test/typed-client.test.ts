// @vitest-environment node
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import openapiTS, { astToString } from 'openapi-typescript';
import { expect, expectTypeOf, test } from 'vitest';

import { createProductClient } from '../src/client';
import type { components, paths } from './fixtures/items.paths';

const fixture = (name: string) => new URL(`./fixtures/${name}`, import.meta.url);

// The committed paths fixture is what `npm run gen:fixture` (openapi-typescript 7.x) writes from the OpenAPI
// 3.1 file; if either side changes without regenerating, this fails.
test('the paths fixture is the openapi-typescript output of the OpenAPI 3.1 fixture', async () => {
  const ast = await openapiTS(fixture('items.openapi.yaml'));
  const committed = await readFile(fileURLToPath(fixture('items.paths.ts')), 'utf8');
  expect(committed.slice(committed.indexOf('export')).trim()).toBe(astToString(ast).trim());
});

// The compile-time half runs in `tsc --noEmit` (npm run typecheck): each @ts-expect-error line below is an
// error today, and the build fails if one stops being an error. The function is never called.
function compileTimeChecks() {
  const client = createProductClient<paths>({ baseUrl: 'http://127.0.0.1:1' });
  expectTypeOf(client.GET).toBeFunction();

  // typed GET: the data is the Item list, and the error uses the profile problem schema
  client.GET('/api/v1/items').then(({ data, error }) => {
    expectTypeOf(data).toEqualTypeOf<components['schemas']['ItemList'] | undefined>();
    expectTypeOf(error).toEqualTypeOf<components['schemas']['Problem'] | undefined>();
    expectTypeOf(data?.items[0]?.version).toEqualTypeOf<number | undefined>();
  });
  // typed POST: the body is checked and the 201 data is an Item
  client.POST('/api/v1/items', { body: { name: 'x' } }).then(({ data, error }) => {
    expectTypeOf(data).toEqualTypeOf<components['schemas']['Item'] | undefined>();
    expectTypeOf(error).toEqualTypeOf<components['schemas']['Problem'] | undefined>();
  });
  client.PUT('/api/v1/items/{id}', { params: { path: { id: 'a' } }, body: { name: 'x', version: 1 } });

  // @ts-expect-error a path that is not in the contract
  client.GET('/api/v1/nope');
  // @ts-expect-error a body with the wrong field
  client.POST('/api/v1/items', { body: { title: 'x' } });
  // @ts-expect-error a body of the wrong type
  client.POST('/api/v1/items', { body: { name: 4 } });
  // @ts-expect-error the body is required on a write
  client.POST('/api/v1/items');
  // @ts-expect-error a method the path does not have
  client.POST('/api/v1/probes/empty', { body: {} });
  // @ts-expect-error a missing required path parameter
  client.PUT('/api/v1/items/{id}', { body: { name: 'x', version: 1 } });
  // @ts-expect-error a query parameter of the wrong type
  client.GET('/api/v1/items', { params: { query: { page_size: 'one' } } });
}
void compileTimeChecks;
