import type { ExplainTreeProps } from '@moabualruz/rice-ui-core/contracts';
import { allExplainIds, defaultExplainLabels, describeExplainNode, type ExplainRow, explainFacts, flattenExplain, neutralize } from '@moabualruz/rice-ui-core/graph';
import { FlashList } from '@shopify/flash-list';
import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Badge } from '../status/Badge.tsx';
import { useTheme } from '../theme.tsx';
import { isHiddenRow, useViewableRange } from '../viewers/range.ts';

// The native ExplainTree (ticket rice-ui-v1/22): the cause chain as an owned tree list (React Native has no tree widget). Each row is
// one accessibility element of role treeitem, read as "label, status, Source: ..., Revision ..., Permission epoch ..., N causes",
// with its expanded state, and a node with causes has a separate chevron button named "Expand label" or "Collapse label". Unknown
// sources, revisions and epochs read as unknown, never blank. The expansion is the product's to control or the component's own.

// ExplainTree takes the shared contract from @moabualruz/rice-ui-core/contracts (docs/STANDARD.md).
export type { ExplainTreeProps } from '@moabualruz/rice-ui-core/contracts';

export function ExplainTree({ label, nodes, defaultExpanded = 'all', expandedKeys, onExpandedChange, labels }: ExplainTreeProps) {
  const t = useTheme();
  const l = useMemo(() => ({ ...defaultExplainLabels, level: (depth: number) => `level ${depth}`, ...labels }), [labels]);
  const [own, setOwn] = useState<Set<string>>(() => (defaultExpanded === 'all' ? allExplainIds(nodes) : new Set()));
  // The contract takes any iterable of ids (the web Tree name); a set is built once per value.
  const controlled = useMemo(() => (expandedKeys === undefined ? undefined : new Set(expandedKeys)), [expandedKeys]);
  const open = controlled ?? own;
  const rows = useMemo(() => flattenExplain(nodes, open), [nodes, open]);
  const { range, onViewableItemsChanged } = useViewableRange();
  const toggle = (id: string) => {
    const next = new Set(open);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setOwn(next);
    onExpandedChange?.(next);
  };
  if (nodes.length === 0)
    return (
      <Text role="status" style={{ color: t.fg2, fontSize: t.fs2, padding: t.sp5 }}>
        {l.empty}
      </Text>
    );
  return (
    <View role="tree" style={{ flex: 1, minHeight: 120 }} testID="explain-tree">
      <Text accessible accessibilityRole="header" style={{ color: t.fg, fontSize: t.fs2, fontWeight: '600' }}>
        {label}
      </Text>
      <FlashList
        testID="explain-tree-list"
        data={rows}
        keyExtractor={(row) => row.node.id}
        extraData={{ range, open }}
        onViewableItemsChanged={onViewableItemsChanged}
        renderItem={({ item: row, index }: { item: ExplainRow; index: number }) => {
          const gone = isHiddenRow(range, index);
          const name = describeExplainNode({ ...row.node, label: neutralize(row.node.label) }, l);
          const facts = explainFacts(row.node, l).slice(1);
          return (
            <View
              accessibilityElementsHidden={gone}
              importantForAccessibility={gone ? 'no-hide-descendants' : 'auto'}
              style={{
                flexDirection: 'row',
                alignItems: 'flex-start',
                paddingStart: t.sp3 + row.depth * t.sp8,
                paddingEnd: t.sp4,
                borderBottomColor: t.border,
                borderBottomWidth: 1,
              }}
              testID={`explain-row-${row.node.id}`}
            >
              {row.expandable ? (
                <Pressable
                  role="button"
                  accessibilityLabel={`${row.expanded ? l.collapse : l.expand} ${neutralize(row.node.label)}`}
                  accessibilityState={{ expanded: row.expanded }}
                  onPress={() => toggle(row.node.id)}
                  style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ color: t.fg2, fontSize: t.fs3 }}>
                    {row.expanded ? '▾' : '▸'}
                  </Text>
                </Pressable>
              ) : (
                <View style={{ width: 44 }} />
              )}
              <View
                accessible
                role="treeitem"
                accessibilityLabel={`${name}, ${l.level(row.depth + 1)}`}
                accessibilityState={row.expandable ? { expanded: row.expanded } : undefined}
                style={{ flex: 1, paddingVertical: t.sp4, gap: t.sp2 }}
              >
                <View
                  accessibilityElementsHidden
                  importantForAccessibility="no-hide-descendants"
                  style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.sp3 }}
                >
                  <Text style={{ color: t.fg, fontSize: t.fs2, fontWeight: '600', flexShrink: 1 }}>{neutralize(row.node.label)}</Text>
                  <Badge decorative tone={row.node.status}>
                    {neutralize(row.node.statusLabel)}
                  </Badge>
                </View>
                <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ gap: t.sp1 }}>
                  {facts.map((fact) => (
                    <Text key={fact} style={{ color: t.fg2, fontSize: t.fs1, fontStyle: /unknown/i.test(fact) ? 'italic' : 'normal' }}>
                      {neutralize(fact)}
                    </Text>
                  ))}
                  {row.node.detail ? <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{neutralize(row.node.detail)}</Text> : null}
                </View>
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}
