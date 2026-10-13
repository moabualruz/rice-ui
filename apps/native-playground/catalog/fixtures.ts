// The CFG-0 golden data of the configuration components (packages/core/test/fixtures/config), typed for the catalog and
// the forms screen. The fixture is shared with the core, web and native tests.
import type { ConfigSchemaResult, EffectiveEntry, JsonSchemaNode, WizardStep } from '@moabualruz/rice-ui-core/config';
import valuesSchema from '../../../packages/core/test/fixtures/config/values.schema.json';
import five from '../../../packages/core/test/fixtures/config/wizard-five-step.json';

export const schema = five.schema as unknown as ConfigSchemaResult;
export const effective = five.effective as unknown as EffectiveEntry[];
export const steps = five.steps as WizardStep[];
export const values = valuesSchema as unknown as JsonSchemaNode;
export const answers = five.answers as Record<string, string>;

// Viewer fixtures (ticket rice-ui-v1/21): a patch, a log with colors and hostile lines, and a short history.
export const PATCH = `--- a/src/resolver.ts
+++ b/src/resolver.ts
@@ -10,3 +10,5 @@ export function resolve(layers: Layer[]) {
   const seen = new Set<string>();
-  if (layer.disabled) continue;
+  if (layer.disabled) {
+    continue;
+  }
   out[key] = value;
@@ -40,3 +42,3 @@ export function explain(key: string) {
   const hit = trace.get(key);
-  return hit ? hit.layer : 'default';
+  return hit ? hit.layer : 'built-in default';
 }
`;

const ESC = '\u001b';
export const LOG_LINES = [
  '2026-10-13T03:00:00Z starting job 4471',
  `${ESC}[32mok${ESC}[0m   resolver ${ESC}[2m0.31s${ESC}[0m`,
  `${ESC}[33mwarn${ESC}[0m slow test: palette rebuild 2.4s`,
  `${ESC}[31mFAIL${ESC}[0m  charts   ${ESC}[1m1 failed${ESC}[0m, 12 passed`,
  `a${ESC}[2Jb${ESC}]0;pwned\u0007c`,
  'done in 41.7s',
];

export const HOSTILE_LINES = ['user\u202eexe.txt', 'nul\u0000 byte', '<script>alert(1)</script>', 'last line'];

export const EVENTS = [
  { id: 'e1', at: '2026-10-13T08:12:00Z', title: 'Claim released', actor: { name: 'agent-7', kind: 'agent' }, source: 'claims log', status: 'released' },
  {
    id: 'e2',
    at: '2026-10-12T21:05:10Z',
    title: 'Plan approved',
    actor: { name: 'review-team', kind: 'team' },
    source: 'plan lineage',
    status: 'approved',
    tone: 'success' as const,
    links: [{ label: 'Open lineage', target: 'lineage:12' }],
  },
  { id: 'e3', at: null, title: 'Imported from the old tracker' },
];
