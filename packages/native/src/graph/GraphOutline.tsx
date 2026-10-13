import { buildGraph, defaultGraphLabels, type GraphEdge, type GraphLabels, type GraphNode, neutralize, type OutlineRow, outline } from '@moabualruz/rice-ui-core/graph';
import { FlashList } from '@shopify/flash-list';
import { useMemo } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Badge } from '../status/Badge.tsx';
import { useTheme } from '../theme.tsx';
import { isHiddenRow, useViewableRange } from '../viewers/range.ts';

// The native GraphOutline (ticket rice-ui-v1/22): the text form of a graph, and the only form on native (the canvas is web only:
// React Flow has no React Native build). Every node is listed once, indented under what it connects to, with how it is reached
// ("blocks"), its kind and its status as a word and a glyph; a node reached a second time is listed again, marked "already listed
// above", and not expanded. Each row is one accessibility element read as "blocks, Build the packages, task, blocked, level 2".

export type GraphOutlineProps = {
  label: string;
  nodes: readonly GraphNode[];
  edges: readonly GraphEdge[];
  labels?: Partial<GraphLabels & { level: (depth: number) => string }>;
  onSelect?: (id: string) => void;
  selectedId?: string;
};

function rowLabel(row: OutlineRow, labels: GraphLabels & { level: (depth: number) => string }): string {
  const parts = [row.via ? `${neutralize(row.via)}` : '', neutralize(row.label)];
  if (row.node.kind) parts.push(neutralize(row.node.kind));
  if (row.node.statusLabel) parts.push(neutralize(row.node.statusLabel));
  if (row.repeated) parts.push(labels.alreadyListed);
  parts.push(labels.level(row.depth + 1));
  return parts.filter(Boolean).join(', ');
}

export function GraphOutline({ label, nodes, edges, labels, onSelect, selectedId }: GraphOutlineProps) {
  const t = useTheme();
  const l = useMemo(() => ({ ...defaultGraphLabels, level: (depth: number) => `level ${depth}`, ...labels }), [labels]);
  const model = useMemo(() => buildGraph(nodes, edges), [nodes, edges]);
  const rows = useMemo(() => outline(model), [model]);
  const { range, onViewableItemsChanged } = useViewableRange();
  if (model.nodes.length === 0)
    return (
      <Text role="status" style={{ color: t.fg2, fontSize: t.fs2, padding: t.sp5 }}>
        {l.noNodes}
      </Text>
    );
  return (
    <View accessibilityLabel={label} style={{ flex: 1, minHeight: 120 }} testID="graph-outline">
      <Text style={{ color: t.fg2, fontSize: t.fs1, paddingVertical: t.sp3 }}>{l.summary(model.nodes.length, model.edges.length)}</Text>
      {model.dangling.length > 0 ? <Text style={{ color: t.fg2, fontSize: t.fs1, paddingBottom: t.sp3 }}>{l.dangling(model.dangling.length)}</Text> : null}
      <FlashList
        testID="graph-outline-list"
        data={rows}
        keyExtractor={(row, i) => `${row.id}:${i}`}
        extraData={{ range, selectedId }}
        onViewableItemsChanged={onViewableItemsChanged}
        renderItem={({ item: row, index }) => {
          const gone = isHiddenRow(range, index);
          const selected = row.id === selectedId && !row.repeated;
          return (
            <Pressable
              accessibilityElementsHidden={gone}
              importantForAccessibility={gone ? 'no-hide-descendants' : 'auto'}
              accessible
              role={onSelect ? 'button' : undefined}
              accessibilityLabel={rowLabel(row, l)}
              accessibilityState={{ selected }}
              onPress={onSelect ? () => onSelect(row.id) : undefined}
              testID={`outline-row-${index}`}
              style={{
                paddingStart: t.sp4 + row.depth * t.sp7,
                paddingVertical: t.sp3,
                paddingEnd: t.sp4,
                minHeight: 44,
                justifyContent: 'center',
                gap: t.sp1,
                backgroundColor: selected ? t.selection : undefined,
                borderBottomColor: t.border,
                borderBottomWidth: 1,
              }}
            >
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: t.sp3 }}
              >
                {row.via ? <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{neutralize(row.via)}</Text> : null}
                <Text style={{ color: t.fg, fontSize: t.fs2, fontWeight: '600', flexShrink: 1 }}>{neutralize(row.label)}</Text>
                {row.node.kind ? <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{neutralize(row.node.kind)}</Text> : null}
                {row.node.status && row.node.statusLabel ? (
                  <Badge decorative tone={row.node.status}>
                    {neutralize(row.node.statusLabel)}
                  </Badge>
                ) : null}
                {row.repeated ? <Text style={{ color: t.fg2, fontSize: t.fs1, fontStyle: 'italic' }}>{l.alreadyListed}</Text> : null}
              </View>
              {row.node.detail && !row.repeated ? (
                <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ color: t.fg2, fontSize: t.fs1 }}>
                  {neutralize(row.node.detail)}
                </Text>
              ) : null}
            </Pressable>
          );
        }}
      />
    </View>
  );
}
