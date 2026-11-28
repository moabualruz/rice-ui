// Shared synthetic workflow draft for the renderer tests (web vitest and native jest-expo). Synthetic data only: no
// current authority, catalogue or runtime.
import { workflowModel } from './models.mjs';

const copy = (value) => JSON.parse(JSON.stringify(value));

export function workflowContext(overrides = {}) {
  return {
    scopeKey: 'demo/workflow/recovery.missed-flight',
    namespace: 'protected.workflow',
    serverRevision: 4,
    model: copy(workflowModel),
    presentation: { positions: { reroute: { x: 80, y: 40 } }, labels: { reroute: 'Reroute' }, viewport: { x: 10, y: 20, zoom: 1 }, collapsed: [] },
    sources: [{ resource: 'synthetic/a13', revision: 'synthetic-version', sha256: 'a'.repeat(64), nodeIds: ['reroute'] }],
    capability: { status: 'current', allowed: ['edit', 'save', 'simulate', 'inspect'], offlineEditing: true },
    ...overrides,
  };
}

export function memoryStorage() {
  const rows = new Map();
  return {
    rows,
    port: {
      getItem: async (key) => rows.get(key) ?? null,
      setItem: async (key, value) => {
        rows.set(key, value);
      },
      removeItem: async (key) => {
        rows.delete(key);
      },
    },
  };
}

export function sequentialIds(prefix = 'minted') {
  let next = 0;
  return () => `${prefix}-${++next}`;
}
