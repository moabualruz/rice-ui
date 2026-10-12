// @vitest-environment node
import { existsSync } from 'node:fs';
import { afterAll, beforeAll, expect, test } from 'vitest';

import type { paths } from './fixtures/items.paths';
import { type StubServer, startStub } from './stub-server';

// The core package must run in plain Node: no DOM, no React Native. This imports the built dist exactly as a
// consumer's Node-side tool or test would, in an environment where document and window do not exist.
const dist = new URL('../dist/index.js', import.meta.url);
let stub: StubServer;
beforeAll(async () => {
  stub = await startStub();
});
afterAll(() => stub.stop());

test('the built dist loads in Node without a DOM and talks to the stub', async () => {
  expect(existsSync(dist), 'run npm run build -w @moabualruz/rice-ui-core first').toBe(true);
  expect(typeof document).toBe('undefined');
  expect(typeof window).toBe('undefined');
  const core = await import(/* @vite-ignore */ dist.href);
  expect(Object.keys(core).sort()).toEqual(['ApiError', 'createProductClient', 'isRetryableLoadError', 'parseApiErrorObject', 'parseRetryAfter', 'unwrap', 'useLoad']);

  const client = core.createProductClient({ baseUrl: stub.url, getToken: () => 'dist-token' }) as import('openapi-fetch').Client<paths>;
  const { data } = await client.GET('/api/v1/echo');
  expect(data?.authorization).toBe('Bearer dist-token');
  const failing = await client.GET('/api/v1/status/{code}', { params: { path: { code: 404 } } });
  expect(() => core.unwrap(failing)).toThrow(core.ApiError);
});
