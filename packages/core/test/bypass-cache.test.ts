import { expect, test } from 'vitest';

import { bypassCache } from '../src/client';

// WebKit adds Cache-Control to a cross-origin preflight when cache is no-store (Tauri webview probe, ticket 05).
test.each([
  ['same origin keeps no-store', 'http://app.test/api/v1/items', 'http://app.test', true],
  ['a relative URL is same origin', '/api/v1/items', 'http://app.test', true],
  ['a Tauri origin calling a loopback server is cross origin', 'http://127.0.0.1:8787/api/v1/items', 'tauri://localhost', false],
  ['another port is cross origin', 'http://app.test:9000/api/v1/items', 'http://app.test', false],
  ['another scheme is cross origin', 'https://app.test/api/v1/items', 'http://app.test', false],
  ['no page location (Node, React Native) keeps no-store', 'http://127.0.0.1:8787/api/v1/items', '', true],
  ['an opaque origin keeps no-store', 'http://127.0.0.1:8787/api/v1/items', 'null', true],
  ['an unparsable URL keeps no-store', 'http://', 'http://app.test', true],
])('%s', (_name, url, origin, expected) => {
  expect(bypassCache(url, origin)).toBe(expected);
});
