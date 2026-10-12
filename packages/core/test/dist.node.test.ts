// @vitest-environment node
import { existsSync } from 'node:fs';
import { afterAll, beforeAll, expect, test, vi } from 'vitest';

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
  expect(Object.keys(core).sort()).toEqual([
    'ApiError',
    'STATUS_TONES',
    'StatusError',
    'aggregateStatus',
    'alwaysActive',
    'backoffDelay',
    'classifyFreshness',
    'createProductClient',
    'defaultAttributionLabels',
    'defaultEvidenceLabels',
    'defaultFreshnessLabels',
    'defaultIntegrationLabels',
    'defaultRatioLabels',
    'describeFreshness',
    'formatDuration',
    'formatRatio',
    'formatUtc',
    'isRetryableLoadError',
    'parseApiErrorObject',
    'parseRetryAfter',
    'subscribe',
    'toMs',
    'unreadReliance',
    'unwrap',
    'useLive',
    'useLoad',
    'visibilityActivity',
  ]);
  // The status vocabulary also loads on its own subpath, without the client and hooks.
  const status = await import(/* @vite-ignore */ new URL('status.js', dist).href);
  expect(status.classifyFreshness({ observedAt: null, now: 0, budgetMs: 1 })).toBe('unknown');

  const client = core.createProductClient({ baseUrl: stub.url, getToken: () => 'dist-token' }) as import('openapi-fetch').Client<paths>;
  const { data } = await client.GET('/api/v1/echo');
  expect(data?.authorization).toBe('Bearer dist-token');
  const failing = await client.GET('/api/v1/status/{code}', { params: { path: { code: 404 } } });
  expect(() => core.unwrap(failing)).toThrow(core.ApiError);

  // the SSE subscriber runs in Node too
  const events: unknown[] = [];
  const live = core.subscribe(`${stub.url}/api/v1/watch`, { onEvent: (e: unknown) => events.push(e) });
  await vi.waitFor(() => expect(stub.sseClientCount).toBe(1), { timeout: 2000 });
  stub.publish('tick', 'from dist');
  await vi.waitFor(() => expect(events).toHaveLength(1), { timeout: 2000 });
  live.close();
});
