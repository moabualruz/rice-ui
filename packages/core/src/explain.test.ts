import { expect, test } from 'vitest';

import { adviceText, allExplainIds, canConfirmImpact, defaultExplainLabels, describeExplainNode, explainFacts, flattenExplain, summarizeImpact } from './explain';

const tree = [
  {
    id: 'root',
    label: 'listen.address',
    status: 'success' as const,
    statusLabel: 'won',
    source: 'environment',
    revision: '14',
    permissionEpoch: 3,
    children: [
      { id: 'repo', label: 'repository layer', status: 'neutral' as const, statusLabel: 'overridden', source: 'repo config', revision: '9', permissionEpoch: 3 },
      {
        id: 'mystery',
        label: 'unnamed layer',
        status: 'unknown' as const,
        statusLabel: 'unknown',
        children: [{ id: 'deep', label: 'deeper', status: 'stale' as const, statusLabel: 'stale', source: null }],
      },
    ],
  },
];

test('the four facts are always listed in the same order, and an unknown source, revision and epoch are said as unknown', () => {
  expect(explainFacts(tree[0] as never)).toEqual(['won', 'Source: environment', 'Revision 14', 'Permission epoch 3']);
  expect(explainFacts(tree[0]?.children?.[1] as never)).toEqual(['unknown', 'Source: unknown', 'Revision: unknown', 'Permission epoch: unknown']);
  expect(explainFacts({ id: 'x', label: 'x', status: 'info', statusLabel: 'info', source: '', revision: '', permissionEpoch: '' })).toEqual([
    'info',
    'Source: unknown',
    'Revision: unknown',
    'Permission epoch: unknown',
  ]);
  expect(explainFacts(tree[0]?.children?.[1]?.children?.[0] as never)[1]).toBe('Source: unknown');
});

test('a node is named with its label, facts and the count of causes below it', () => {
  expect(describeExplainNode(tree[0] as never)).toBe('listen.address, won, Source: environment, Revision 14, Permission epoch 3, 2 causes');
  expect(describeExplainNode(tree[0]?.children?.[0] as never)).toBe('repository layer, overridden, Source: repo config, Revision 9, Permission epoch 3');
  expect(describeExplainNode(tree[0]?.children?.[1] as never, { ...defaultExplainLabels, causes: (n) => `${n} cause` })).toContain('1 cause');
});

test('flattenExplain shows the rows of the expanded nodes in reading order', () => {
  expect(flattenExplain(tree as never, new Set()).map((r) => [r.node.id, r.depth, r.expandable, r.expanded])).toEqual([['root', 0, true, false]]);
  expect(flattenExplain(tree as never, new Set(['root'])).map((r) => [r.node.id, r.depth])).toEqual([
    ['root', 0],
    ['repo', 1],
    ['mystery', 1],
  ]);
  const all = allExplainIds(tree as never);
  expect([...all]).toEqual(['root', 'repo', 'mystery', 'deep']);
  const rows = flattenExplain(tree as never, all);
  expect(rows.map((r) => r.node.id)).toEqual(['root', 'repo', 'mystery', 'deep']);
  expect(rows[2]).toMatchObject({ index: 1, size: 2, expanded: true });
});

test('impact counts: unknown is never zero, an observed zero is a zero, and blockers stop the confirm', () => {
  const s = summarizeImpact(
    [
      { id: 'docs', label: 'Documents', count: 12 },
      { id: 'links', label: 'Links', count: 0 },
      { id: 'views', label: 'Views' },
      { id: 'sessions', label: 'Sessions', count: null },
      { id: 'bad', label: 'Bad', count: Number.NaN },
    ],
    [],
  );
  expect(s).toEqual({ counted: 12, unknown: ['views', 'sessions', 'bad'], none: ['links'], canConfirm: true });
  expect(summarizeImpact([], [{ id: 'b', label: 'Held', reason: 'A release is running' }]).canConfirm).toBe(false);
});

test('advice never turns an unknown denominator into a percent', () => {
  expect(adviceText({ id: 'a', label: 'a', relevant: 7, total: 12 })).toBe('7 of 12 (58%)');
  expect(adviceText({ id: 'a', label: 'a', relevant: 7 })).toBe('7 relevant, total unknown');
  expect(adviceText({ id: 'a', label: 'a' })).toBe('Relevance unknown');
  expect(adviceText({ id: 'a', label: 'a', relevant: 0, total: 0 })).not.toMatch(/%/);
});

test('the confirm gate needs no blockers, the acknowledgement and, when asked, the exact phrase', () => {
  const base = { blockers: [], acknowledged: true };
  expect(canConfirmImpact(base)).toBe(true);
  expect(canConfirmImpact({ ...base, acknowledged: false })).toBe(false);
  expect(canConfirmImpact({ ...base, blockers: [{ id: 'b', label: 'b', reason: 'r' }] })).toBe(false);
  expect(canConfirmImpact({ ...base, phrase: 'DELETE', typed: 'delete' })).toBe(false);
  expect(canConfirmImpact({ ...base, phrase: 'DELETE', typed: 'DELETE' })).toBe(true);
});
