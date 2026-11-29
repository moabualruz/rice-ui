import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { test } from 'node:test';

import { previewPort, waitForPreview } from '../fixtures/web/preview-port.mjs';

test('web fixture preview ports skip Node fetch blocked port 4190', () => {
  const ports = Array.from({ length: 200 }, (_, pid) => previewPort(pid));
  assert.equal(new Set(ports).size, ports.length);
  assert.ok(ports.every((port) => port >= 4179 && port <= 4379));
  assert.ok(!ports.includes(4190));
});

test('waitForPreview waits for a slow preview to answer instead of failing after a few refused connections', async () => {
  let calls = 0;
  const refused = Object.assign(new Error('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
  const fetchImpl = async () => {
    calls += 1;
    if (calls < 50) throw refused;
    return { ok: true, status: 200 };
  };
  await waitForPreview('http://127.0.0.1:1/', new EventEmitter(), { timeoutMs: 5_000, intervalMs: 1, fetchImpl });
  assert.equal(calls, 50);
});

test('waitForPreview fails with the reason when the time runs out or the preview exits', async () => {
  const refused = Object.assign(new Error('fetch failed'), { cause: { code: 'ECONNREFUSED' } });
  await assert.rejects(
    waitForPreview('http://127.0.0.1:1/', new EventEmitter(), { timeoutMs: 30, intervalMs: 5, fetchImpl: async () => Promise.reject(refused) }),
    /did not answer within 30 ms \(last: ECONNREFUSED\)/,
  );
  await assert.rejects(
    waitForPreview('http://127.0.0.1:1/', new EventEmitter(), { timeoutMs: 30, intervalMs: 5, fetchImpl: async () => ({ ok: false, status: 503 }) }),
    /last: HTTP 503/,
  );
  const child = new EventEmitter();
  setTimeout(() => child.emit('exit', 1, null), 5);
  await assert.rejects(
    waitForPreview('http://127.0.0.1:1/', child, { timeoutMs: 5_000, intervalMs: 2, fetchImpl: async () => Promise.reject(refused) }),
    /preview process exited \(code 1, signal null\)/,
  );
  assert.equal(child.listenerCount('exit'), 0);
});
