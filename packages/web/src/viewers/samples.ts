// Sample inputs shared by the viewer stories. Plain strings; nothing here is a product's data.
export const PATCH = `diff --git a/src/resolver.ts b/src/resolver.ts
index 4f2a1c3..9d8e7b6 100644
--- a/src/resolver.ts
+++ b/src/resolver.ts
@@ -10,9 +10,11 @@ export function resolve(layers: Layer[]) {
   const seen = new Set<string>();
   for (const layer of layers) {
-    if (layer.disabled) continue;
+    if (layer.disabled) {
+      continue;
+    }
     for (const [key, value] of Object.entries(layer.values)) {
       if (seen.has(key)) continue;
       seen.add(key);
-      out[key] = value;
+      out[key] = { value, layer: layer.name };
     }
   }
@@ -40,4 +42,4 @@ export function explain(key: string) {
   const hit = trace.get(key);
   // The winning layer is the first one that set the key.
-  return hit ? hit.layer : 'default';
+  return hit ? hit.layer : 'built-in default';
 }
`;

export const BEFORE = ['name: rice', 'version: 1', 'features:', '  search: true', '  graph: false', 'limits:', '  rows: 1000', 'owner: platform', ''].join('\n');
export const AFTER = ['name: rice', 'version: 2', 'features:', '  search: true', '  graph: true', '  diff: true', 'limits:', '  rows: 5000', 'owner: platform', ''].join('\n');

export function bigChange(lines: number): { before: string; after: string } {
  const before = Array.from({ length: lines }, (_, i) => `const value${i} = compute(${i}); // step ${i}`);
  const after = before.map((l, i) => (i % 9 === 0 ? l.replace('compute', 'recompute') : l));
  return { before: before.join('\n'), after: after.join('\n') };
}

export const ESC = '\u001b';

export const LOG_LINES = [
  '2026-10-13T03:00:00Z starting job 4471',
  `${ESC}[1m${ESC}[36m==>${ESC}[0m checkout ${ESC}[2m(depth 1)${ESC}[0m`,
  `${ESC}[32mok${ESC}[0m   resolver ${ESC}[2m0.31s${ESC}[0m`,
  `${ESC}[32mok${ESC}[0m   shell    ${ESC}[2m1.02s${ESC}[0m`,
  `${ESC}[33mwarn${ESC}[0m slow test: palette rebuild 2.4s`,
  `${ESC}[31mFAIL${ESC}[0m  charts   ${ESC}[1m1 failed${ESC}[0m, 12 passed`,
  `${ESC}[31m  expected 3, received 4${ESC}[0m`,
  `${ESC}[4mretrying${ESC}[0m with --runInBand`,
  `${ESC}[34mnote${ESC}[0m cache restored from turbo (2.1 MB)`,
  'done in 41.7s',
];

export function manyLines(n: number): string[] {
  return Array.from({ length: n }, (_, i) =>
    i % 17 === 0 ? `${ESC}[33mwarn${ESC}[0m line ${i + 1}: retrying request ${i * 7}` : `line ${i + 1}: processed item ${i * 13} in ${(i % 90) + 10} ms`,
  );
}

export const HOSTILE_LOG = [
  // convention-ok: sample data for the stories, hostile on purpose
  '<img src=x onerror="alert(1)"> <script>alert(1)</script>',
  `title${ESC}]0;pwned${'\u0007'} and cursor${ESC}[2J${ESC}[10;10Hmoves${ESC}[?25l hidden`,
  `${ESC}]8;;https://evil.example${'\u0007'}click me${ESC}]8;;${'\u0007'}`,
  'invoice\u202egnp.exe (bidi override) and a zero\u200bwidth space',
  'NUL \u0000 BEL \u0007 and a lone surrogate \ud83d here',
  `${ESC}[38;2;255;0;0;48;2;0;0;0mtrue color on its own background${ESC}[0m`,
  'replacement characters from malformed UTF-8: ���',
  `giant ${'x'.repeat(50_000)}`,
];

export const EVENTS = [
  { id: 'e1', at: '2026-10-13T08:12:00Z', title: 'Claim released', actor: { name: 'agent-7', kind: 'agent' }, source: 'claims log', status: 'released', tone: 'neutral' as const },
  {
    id: 'e2',
    at: '2026-10-13T07:40:31Z',
    title: 'Revision 12 saved',
    detail: 'Acceptance list changed: 2 added, 1 removed.',
    actor: { name: 'Mo', kind: 'human' },
    source: 'document revisions',
    links: [
      { label: 'Open diff', href: '#diff-f0-R1' },
      { label: 'Open lineage', target: 'lineage:12' },
    ],
  },
  {
    id: 'e3',
    at: '2026-10-12T21:05:10Z',
    title: 'Plan approved',
    actor: { name: 'review-team', kind: 'team' },
    source: 'plan lineage',
    status: 'approved',
    tone: 'success' as const,
  },
  { id: 'e4', at: '2026-10-12T09:30:00Z', title: 'Claimed', actor: { name: 'agent-7', kind: 'agent' }, source: 'claims log', status: 'active', tone: 'info' as const },
  { id: 'e5', at: null, title: 'Imported from the old tracker', detail: 'The source did not record when.', source: 'import' },
];

export function manyEvents(n: number) {
  return Array.from({ length: n }, (_, i) => ({
    id: `m${i}`,
    at: Date.UTC(2026, 9, 1 + Math.floor(i / 8), 8 + (i % 8), i % 60, 0),
    title: `Session step ${i + 1}`,
    actor: { name: `agent-${i % 5}`, kind: 'agent' },
    source: 'session lineage',
  }));
}
