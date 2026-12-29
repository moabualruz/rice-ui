import type { WorkflowAuthoringLabels } from '@moabualruz/rice-ui-core/contracts';
import { useTheme } from '@moabualruz/rice-ui-native';
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { type GestureResponderEvent, PanResponder, Pressable, Text, View } from 'react-native';
import Svg, { G, Path, Rect } from 'react-native-svg';

import type { WorkflowEditor } from '../workflow/controller.js';
import { type NativeWorkflowInteraction, type NodeBox, type Point, screenPoint } from '../workflow/interaction.js';
import { constructName, type NameMap } from '../workflow/names.js';
import { NODE_WIDTH, placeNodes } from '../workflow/placement.js';

export const NODE_MIN_HEIGHT = 112;

/** The node boxes of the canvas, in graph coordinates: the committed or gesture positions, free cells of a grid for the
 * rest. Only committed positions decide about the grid, so nothing else moves during a gesture. */
export function nodeBoxes(nodeIds: readonly string[], positions: Readonly<Record<string, Point>>, heights: Readonly<Record<string, number>> = {}, committed = positions) {
  const heightOf = (id: string) => Math.max(NODE_MIN_HEIGHT, heights[id] ?? 0);
  const placed = placeNodes(nodeIds, committed, heightOf, { origin: 60, rowStep: 180 });
  const boxes = new Map<string, NodeBox>();
  for (const [id, point] of placed) boxes.set(id, { ...(positions[id] ?? point), width: NODE_WIDTH, height: heightOf(id) });
  return boxes;
}

/** A cubic connection from the end side of one box to the start side of the next. */
export function edgePath(from: NodeBox, to: NodeBox) {
  const x1 = from.x + from.width;
  const y1 = from.y + from.height / 2;
  const x2 = to.x;
  const y2 = to.y + to.height / 2;
  const bend = Math.max(40, Math.abs(x2 - x1) / 2);
  return `M${x1},${y1} C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}`;
}

/** The native workflow canvas: react-native-svg paints boxes and connections; each node is a real Pressable with its
 * name, selected state and an "open inspector" action, so VoiceOver and TalkBack reach every node. One finger pans or
 * moves the selected node by the gesture purpose, two fingers zoom; the outline is the complete non-gesture path. The
 * graph keeps left-to-right geometry in right-to-left layouts, like a map. */
export function WorkflowCanvas({
  editor,
  interaction,
  words,
  constructNames,
  onGestureOwnership,
}: {
  editor: WorkflowEditor;
  interaction: NativeWorkflowInteraction;
  words: WorkflowAuthoringLabels;
  constructNames?: NameMap;
  onGestureOwnership?: (active: boolean) => void;
}) {
  const t = useTheme();
  const snapshot = useSyncExternalStore(editor.subscribe, editor.snapshot, editor.snapshot);
  const view = useSyncExternalStore(interaction.subscribe, interaction.snapshot, interaction.snapshot);
  const container = useRef<View | null>(null);
  const origin = useRef<Point | null>(null);
  const touches = useRef<Point[]>([]);
  const active = useRef(false);
  const [size, setSize] = useState({ width: 320, height: 420 });
  const [heights, setHeights] = useState<Record<string, number>>({});
  const boxes = nodeBoxes(snapshot.model?.nodes.map((node) => node.id) ?? [], view.positions, heights, snapshot.presentation.positions);
  const latest = useRef({ boxes, selected: snapshot.selected });
  latest.current = { boxes, selected: snapshot.selected };
  const remember = (event: GestureResponderEvent) => {
    touches.current = event.nativeEvent.touches.slice(0, 2).map((touch) => ({ x: touch.pageX, y: touch.pageY }));
  };
  const points = () => {
    const at = origin.current;
    return at ? touches.current.map((touch) => ({ x: touch.x - at.x, y: touch.y - at.y })) : [];
  };
  const end = (finish: boolean) => {
    active.current = false;
    origin.current = null;
    if (finish) interaction.finish();
    else interaction.cancelGesture();
    onGestureOwnership?.(false);
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: the responder reads the latest geometry through refs
  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: (event) => event.nativeEvent.touches.length === 2,
        onMoveShouldSetPanResponder: (event, gesture) =>
          event.nativeEvent.touches.length === 2 || (interaction.snapshot().mode !== 'select' && (Math.abs(gesture.dx) > 4 || Math.abs(gesture.dy) > 4)),
        onPanResponderGrant: (event) => {
          active.current = true;
          remember(event);
          onGestureOwnership?.(true);
          container.current?.measureInWindow((x, y) => {
            if (!active.current) return;
            origin.current = { x, y };
            const current = latest.current;
            if (!interaction.begin(points(), current.selected ? current.boxes.get(current.selected) : undefined)) end(false);
          });
        },
        onPanResponderMove: (event) => {
          remember(event);
          if (active.current && origin.current) interaction.update(points());
        },
        onPanResponderRelease: () => end(true),
        onPanResponderTerminate: () => end(false),
        onPanResponderTerminationRequest: () => true,
        onShouldBlockNativeResponder: () => active.current,
      }),
    [interaction, onGestureOwnership],
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: an unmount cancels an unfinished gesture once
  useEffect(
    () => () => {
      if (active.current) end(false);
    },
    [],
  );
  const model = snapshot.model;
  if (!model) return null;
  const status = (id: string) =>
    snapshot.inspection?.semanticHash === snapshot.semanticHash ? (snapshot.inspection?.events.filter((event) => event.nodeId === id).at(-1)?.state ?? null) : null;
  return (
    <View
      ref={container}
      testID="authoring-native-canvas"
      accessibilityLabel={words.canvasLabel}
      onLayout={(event) => setSize({ width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height })}
      style={{ height: 420, width: '100%', overflow: 'hidden', backgroundColor: t.surfaceSunk, borderRadius: t.rMd, direction: 'ltr' }}
      {...responder.panHandlers}
    >
      <Svg width={size.width} height={size.height} pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants">
        <G transform={`translate(${view.viewport.x} ${view.viewport.y}) scale(${view.viewport.zoom})`}>
          {model.edges.map((edge) => {
            const from = boxes.get(edge.from);
            const to = boxes.get(edge.to);
            if (!from || !to) return null;
            const on = snapshot.selected === edge.id;
            return <Path key={edge.id} d={edgePath(from, to)} fill="none" stroke={on ? t.accent : t.fg3} strokeWidth={on ? 3 : 1.5} />;
          })}
          {model.nodes.map((node) => {
            const box = boxes.get(node.id) as NodeBox;
            const on = snapshot.selected === node.id;
            return (
              <Rect key={node.id} x={box.x} y={box.y} width={box.width} height={box.height} rx={8} fill={on ? t.accentSoft : t.surface} stroke={on ? t.accent : t.borderStrong} />
            );
          })}
        </G>
      </Svg>
      {model.nodes.map((node) => {
        const box = boxes.get(node.id) as NodeBox;
        const at = screenPoint(box, view.viewport);
        const state = status(node.id);
        const name = `${snapshot.presentation.labels[node.id] ?? node.id} / ${constructName(node.kind, constructNames)}${state ? ` / ${state}` : ''}`;
        return (
          <Pressable
            key={node.id}
            testID={`authoring-canvas-node-${node.id}`}
            accessibilityRole="button"
            accessibilityLabel={name}
            accessibilityHint={words.nodeHint}
            accessibilityState={{ selected: snapshot.selected === node.id }}
            accessibilityActions={[{ name: 'activate' }, { name: 'inspect', label: words.openInspector }]}
            onAccessibilityAction={(event) => (event.nativeEvent.actionName === 'inspect' ? interaction.inspect(node.id) : interaction.select(node.id))}
            onPress={() => interaction.select(node.id)}
            onLongPress={view.mode === 'move' ? undefined : () => interaction.inspect(node.id)}
            style={{
              position: 'absolute',
              // convention-ok: graph coordinates run left to right in every layout direction, like a map
              left: at.x,
              top: at.y,
              width: Math.max(48, box.width * view.viewport.zoom),
              minHeight: Math.max(48, box.height * view.viewport.zoom),
              padding: t.sp4,
            }}
          >
            <View
              onLayout={(event) => {
                const height = (event.nativeEvent.layout.height + 24) / Math.max(0.5, view.viewport.zoom);
                if (Math.abs((heights[node.id] ?? NODE_MIN_HEIGHT) - height) > 2) setHeights((current) => ({ ...current, [node.id]: height }));
              }}
            >
              <Text allowFontScaling style={{ color: t.fg, fontSize: t.fs2, fontWeight: '600' }}>
                {snapshot.presentation.labels[node.id] ?? node.id}
              </Text>
              <Text allowFontScaling style={{ color: t.fg2, fontSize: t.fs1 }}>
                {constructName(node.kind, constructNames)}
                {state ? ` / ${state}` : ''}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}
