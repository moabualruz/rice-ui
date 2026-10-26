import assert from 'node:assert/strict';
import { test } from 'node:test';

import { previewPort } from '../fixtures/web/preview-port.mjs';

test('web fixture preview ports skip Node fetch blocked port 4190', () => {
  const ports = Array.from({ length: 200 }, (_, pid) => previewPort(pid));
  assert.equal(new Set(ports).size, ports.length);
  assert.ok(ports.every((port) => port >= 4179 && port <= 4379));
  assert.ok(!ports.includes(4190));
});
