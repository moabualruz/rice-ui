import { buildGraph, defaultGraphLabels, type GraphEdge, type GraphLabels, type GraphNode, neutralize, type OutlineRow, outline } from '@moabualruz/rice-ui-core/graph';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { Fragment, type ReactNode, useMemo } from 'react';

import { Badge } from '../ui/kit';

// GraphOutline is the text form of a graph (ticket rice-ui-v1/22): every node once, nested under what it connects to, with the
// way it is reached ("blocks", "depends on") and its status as a word and a glyph. It is the required fallback beside the web
// GraphCanvas (a person who cannot use the picture, a screen reader, a print) and the only form on native. A node reached a
// second time is listed again, marked "already listed above", and not expanded, so the outline is finite for any graph. Edges
// that name a node the graph does not have are counted in a note; they are never drawn and never dropped silently.

const s = stylex.create({
  root: { display: 'grid', gap: t.sp4, minWidth: 0 },
  summary: { margin: 0, color: t.fg2, fontSize: t.fs1 },
  list: { listStyle: 'none', margin: 0, paddingInlineStart: 0, display: 'grid', gap: t.sp2 },
  nested: { listStyle: 'none', margin: 0, paddingInlineStart: t.sp8, display: 'grid', gap: t.sp2, borderInlineStart: `1px solid ${t.border}` },
  item: { display: 'grid', gap: t.sp2, minWidth: 0 },
  row: { display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: t.sp4, rowGap: t.sp1, overflowWrap: 'anywhere' },
  label: { color: t.fg, fontWeight: t.fwEmph },
  button: {
    padding: 0,
    borderWidth: 0,
    backgroundColor: 'transparent',
    color: t.fg,
    fontFamily: 'inherit',
    fontSize: 'inherit',
    fontWeight: t.fwEmph,
    textAlign: 'start',
    textDecorationLine: 'underline',
    textDecorationStyle: 'dotted',
    cursor: 'pointer',
    overflowWrap: 'anywhere',
    minHeight: '24px',
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '2px',
    outlineColor: t.focus,
  },
  via: { color: t.fg2, fontSize: t.fs1 },
  kind: { color: t.fg2, fontSize: t.fs1 },
  repeated: { color: t.fg2, fontStyle: 'italic', fontSize: t.fs1 },
  detail: { margin: 0, color: t.fg2, fontSize: t.fs1, overflowWrap: 'anywhere' },
  note: { margin: 0, color: t.fg2, fontSize: t.fs1 },
  empty: { color: t.fg2 },
});

export type GraphOutlineProps = {
  /** The accessible name of the outline ("Frontier graph, text form"). */
  label: string;
  nodes: readonly GraphNode[];
  edges: readonly GraphEdge[];
  labels?: Partial<GraphLabels>;
  /** Called with a node id when its label is chosen; without it the labels are plain text. */
  onSelect?: (id: string) => void;
  /** The node to mark as the current one (aria-current). */
  selectedId?: string;
};

type Tree = { row: OutlineRow; children: Tree[] };

function toTree(rows: OutlineRow[]): Tree[] {
  const roots: Tree[] = [];
  const stack: Tree[] = [];
  for (const row of rows) {
    const node: Tree = { row, children: [] };
    stack.length = row.depth;
    const parent = stack[row.depth - 1];
    if (parent) parent.children.push(node);
    else roots.push(node);
    stack[row.depth] = node;
  }
  return roots;
}

export function GraphOutline({ label, nodes, edges, labels, onSelect, selectedId }: GraphOutlineProps) {
  const l = useMemo<GraphLabels>(() => ({ ...defaultGraphLabels, ...labels }), [labels]);
  const model = useMemo(() => buildGraph(nodes, edges), [nodes, edges]);
  const rows = useMemo(() => outline(model), [model]);
  const trees = useMemo(() => toTree(rows), [rows]);

  const renderTree = (list: Tree[], nested: boolean): ReactNode => (
    <ul {...stylex.props(nested ? s.nested : s.list)}>
      {list.map(({ row, children }) => (
        <li
          key={`${row.id}:${row.depth}:${row.via ?? ''}:${row.repeated ? 'r' : 'n'}`}
          {...stylex.props(s.item)}
          aria-current={row.id === selectedId && !row.repeated ? 'location' : undefined}
        >
          <div {...stylex.props(s.row)}>
            {row.via && <span {...stylex.props(s.via)}>{neutralize(row.via)}</span>}
            {onSelect ? (
              <button type="button" onClick={() => onSelect(row.id)} {...stylex.props(s.button)}>
                {neutralize(row.label)}
              </button>
            ) : (
              <span {...stylex.props(s.label)}>{neutralize(row.label)}</span>
            )}
            {row.node.kind && <span {...stylex.props(s.kind)}>{neutralize(row.node.kind)}</span>}
            {row.node.status && row.node.statusLabel && <Badge tone={row.node.status}>{neutralize(row.node.statusLabel)}</Badge>}
            {row.repeated && <span {...stylex.props(s.repeated)}>{l.alreadyListed}</span>}
          </div>
          {row.node.detail && !row.repeated && <p {...stylex.props(s.detail)}>{neutralize(row.node.detail)}</p>}
          {children.length > 0 && <Fragment>{renderTree(children, true)}</Fragment>}
        </li>
      ))}
    </ul>
  );

  return (
    <section aria-label={label} {...stylex.props(s.root)}>
      <p {...stylex.props(s.summary)}>{l.summary(model.nodes.length, model.edges.length)}</p>
      {model.dangling.length > 0 && <p {...stylex.props(s.note)}>{l.dangling(model.dangling.length)}</p>}
      {model.nodes.length === 0 ? (
        <p role="status" {...stylex.props(s.empty)}>
          {l.noNodes}
        </p>
      ) : (
        renderTree(trees, false)
      )}
    </section>
  );
}
