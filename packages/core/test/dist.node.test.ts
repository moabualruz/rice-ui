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
    'EditHistoryError',
    'FeedbackProvider',
    'LAYER_ORDER',
    'SAFE_URL_PROTOCOLS',
    'STATUS_TONES',
    'SessionError',
    'StatusError',
    'addTags',
    'aggregateStatus',
    'alwaysActive',
    'avatarDiameter',
    'avatarInitials',
    'avatarMetrics',
    'backoffDelay',
    'boundedPageSize',
    'buildFields',
    'canAdvance',
    'checkJson',
    'classifyDeviceFailure',
    'classifyFreshness',
    'clearPagedQueries',
    'coerceValue',
    'configStandardSchema',
    'copyText',
    'countCharacters',
    'createDraftSession',
    'createDraftStore',
    'createEditHistory',
    'createExpoTokenStore',
    'createFeedback',
    'createKeyedDraftStore',
    'createMemoryTokenStore',
    'createProductClient',
    'createSession',
    'createTauriTokenStore',
    'createWebSession',
    'createWizardState',
    'defaultAttributionLabels',
    'defaultConfigLabels',
    'defaultEvidenceLabels',
    'defaultFreshnessLabels',
    'defaultIntegrationLabels',
    'defaultRatioLabels',
    'describeFreshness',
    'deviceTone',
    'diffValues',
    'displayValue',
    'draftStorageKey',
    'editEffect',
    'flattenValues',
    'formatDuration',
    'formatJson',
    'formatRatio',
    'formatUtc',
    'hapticForTone',
    'initialValues',
    'initials',
    'invalidatePagedQueries',
    'isDeviceFailure',
    'isDirty',
    'isRedactedSecret',
    'isRetryableLoadError',
    'isSecretRef',
    'keyOfPointer',
    'layerRank',
    'layerWord',
    'nestValues',
    'normalizeProblem',
    'parseApiErrorObject',
    'parseDraft',
    'parseRetryAfter',
    'parseSecretRef',
    'passwordConfirmation',
    'passwordStrength',
    'planRecovery',
    'safeUrl',
    'secretRefText',
    'serializeApiErrorObject',
    'sessionBlocked',
    'shouldConfirmLeave',
    'subscribe',
    'toDraft',
    'toLoadError',
    'toMs',
    'typedValues',
    'unreadReliance',
    'unwrap',
    'useConfigForm',
    'useDraftRecovery',
    'useEditHistory',
    'useFeedback',
    'useLive',
    'useLoad',
    'usePagedQuery',
    'useSessionSnapshot',
    'useWizard',
    'validateConfig',
    'valuesDiffer',
    'visibilityActivity',
    'wizardReducer',
    'wizardStatuses',
  ]);
  const oidc = await import(/* @vite-ignore */ new URL('oidc.js', dist).href);
  expect(Object.keys(oidc).sort()).toEqual(['OidcError', 'buildAuthorizeUrl', 'createPkce', 'discoverOidc', 'exchangeCode']);
  // The status vocabulary also loads on its own subpath, without the client and hooks.
  const status = await import(/* @vite-ignore */ new URL('status.js', dist).href);
  expect(status.classifyFreshness({ observedAt: null, now: 0, budgetMs: 1 })).toBe('unknown');
  expect(status.presentControlStatus({ kind: 'offline' }).label).toBe('Offline');
  // The configuration model, and the two JSON Schema engines, load on their own subpaths in Node.
  const config = await import(/* @vite-ignore */ new URL('configEntry.js', dist).href);
  expect(config.parseSecretRef('env:RICE_TOKEN')?.scheme).toBe('env');
  // The field models load on their own subpath in Node: the date-time resolution needs no DOM.
  const fields = await import(/* @vite-ignore */ new URL('fieldsEntry.js', dist).href);
  expect(fields.parseMoneyInput('1,234.5', 'USD')).toEqual({ kind: 'ok', money: { amount: '1234.50', currency: 'USD' } });
  expect(fields.resolveDateTime({ localDate: '2026-02-01', localTime: '10:30', zone: 'UTC' }).kind).toBe('ok');
  const schema = { type: 'object', properties: { a: { type: 'integer', minimum: 1 } } };
  for (const entry of ['ajv.js', 'cfworker.js']) {
    const engine = await import(/* @vite-ignore */ new URL(entry, dist).href);
    const validate = (engine.ajvValidator ?? engine.cfworkerValidator)(schema);
    expect(validate({ a: 0 }).map((p: { code: string }) => p.code)).toEqual(['schema-minimum']);
  }

  const client = core.createProductClient({ baseUrl: stub.url, getToken: () => 'dist-token' }) as import('openapi-fetch').Client<paths>;
  const { data } = await client.GET('/api/v1/probes/echo');
  expect(data?.authorization).toBe('Bearer dist-token');
  const failing = await client.GET('/api/v1/statuses/{code}', { params: { path: { code: 404 } } });
  expect(() => core.unwrap(failing)).toThrow(core.ApiError);

  // the SSE subscriber runs in Node too
  const events: unknown[] = [];
  const live = core.subscribe(`${stub.url}/api/v1/events`, { onEvent: (e: unknown) => events.push(e) });
  try {
    await vi.waitFor(() => expect(stub.sseClientCount).toBe(1), { timeout: 2000 });
    stub.publish('tick', 'from dist');
    await vi.waitFor(() => expect(events).toHaveLength(1), { timeout: 2000 });
  } finally {
    live.close();
  }
  // Cold dist/subpath imports took 12.56 s on a shared runner; 20 s retains a bounded integration deadline.
}, 20_000);
