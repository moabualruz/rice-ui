import { allExplainIds, defaultExplainLabels, describeExplainNode, type ExplainLabels, type ExplainNode, explainFacts, neutralize } from '@moabualruz/rice-ui-core/graph';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { useMemo } from 'react';
import { Button, Collection, Tree, TreeItem, TreeItemContent } from 'react-aria-components';

import { Badge } from '../ui/kit';

// ExplainTree is a cause chain (ticket rice-ui-v1/22): why the value is what it is, layer by layer. It is React Aria's Tree, so
// the keyboard and screen reader behavior are the platform tree pattern (arrow keys move, Right and Left expand and collapse,
// Home and End jump, typeahead finds a node by its label). Each node shows its status as a word and a glyph, then its source,
// its revision and its permission epoch, in that order, always all four: a fact nobody could name reads "unknown", it is never a
// blank. Used for "which layer won" (CB-03), invalidation (HYP-1) and downgrade explanations (CB-23).

const s = stylex.create({
  tree: { display: 'block', margin: 0, padding: 0, minWidth: 0, color: t.fg, overflowWrap: 'anywhere' },
  item: {
    display: 'flex',
    alignItems: 'flex-start',
    gap: t.sp4,
    paddingBlock: t.sp3,
    paddingInlineEnd: t.sp4,
    borderBlockEnd: `1px solid ${t.border}`,
    outlineStyle: { default: 'none', ':focus-visible': 'solid' },
    outlineWidth: '2px',
    outlineOffset: '-2px',
    outlineColor: t.focus,
    cursor: 'default',
  },
  focused: { outlineStyle: 'solid', outlineWidth: '2px', outlineOffset: '-2px', outlineColor: t.focus },
  chevron: {
    flex: 'none',
    width: '24px',
    height: '24px',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 0,
    borderWidth: 0,
    backgroundColor: 'transparent',
    color: t.fg2,
    cursor: 'pointer',
  },
  spacer: { flex: 'none', width: '24px' },
  body: { display: 'grid', gap: t.sp2, minWidth: 0, flex: 1 },
  head: { display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', columnGap: t.sp4, rowGap: t.sp1 },
  label: { color: t.fg, fontWeight: t.fwEmph, overflowWrap: 'anywhere' },
  facts: { display: 'flex', flexWrap: 'wrap', columnGap: t.sp6, rowGap: t.sp1, margin: 0, padding: 0, listStyle: 'none', color: t.fg2, fontSize: t.fs1, minWidth: 0 },
  unknown: { fontStyle: 'italic' },
  detail: { margin: 0, color: t.fg2, fontSize: t.fs1, overflowWrap: 'anywhere' },
  empty: { padding: t.sp5, color: t.fg2 },
});

export type ExplainTreeProps = {
  /** The accessible name of the tree ("Why listen.address is 127.0.0.1:8080"). */
  label: string;
  nodes: readonly ExplainNode[];
  /** Start with every node open (default) or only the roots. */
  defaultExpanded?: 'all' | 'roots';
  expandedKeys?: Iterable<string>;
  onExpandedChange?: (keys: Set<string>) => void;
  labels?: Partial<ExplainLabels>;
};

type Words = ExplainLabels;

function Node({ node, words }: { node: ExplainNode; words: Words }) {
  const facts = explainFacts(node, words);
  const label = describeExplainNode({ ...node, label: neutralize(node.label), source: node.source ? neutralize(node.source) : node.source }, words);
  return (
    <TreeItem id={node.id} textValue={neutralize(node.label)} aria-label={label} className={stylex.props(s.item).className ?? ''}>
      <TreeItemContent>
        {({ hasChildItems, isExpanded }) => (
          <>
            {hasChildItems ? (
              <Button slot="chevron" className={stylex.props(s.chevron).className ?? ''}>
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d={isExpanded ? 'M2.5 4.5L6 8l3.5-3.5' : 'M4.5 2.5L8 6 4.5 9.5'} />
                </svg>
              </Button>
            ) : (
              <span aria-hidden="true" {...stylex.props(s.spacer)} />
            )}
            <div {...stylex.props(s.body)}>
              <div {...stylex.props(s.head)}>
                <span {...stylex.props(s.label)}>{neutralize(node.label)}</span>
                <Badge tone={node.status}>{neutralize(node.statusLabel)}</Badge>
              </div>
              <ul {...stylex.props(s.facts)}>
                {facts.slice(1).map((fact, i) => (
                  <li key={fact} {...stylex.props(/unknown/i.test(fact) && s.unknown)} data-fact={['source', 'revision', 'epoch'][i]}>
                    {neutralize(fact)}
                  </li>
                ))}
              </ul>
              {node.detail && <p {...stylex.props(s.detail)}>{neutralize(node.detail)}</p>}
            </div>
          </>
        )}
      </TreeItemContent>
      <Collection items={node.children ?? []}>{(child: ExplainNode) => <Node node={child} words={words} />}</Collection>
    </TreeItem>
  );
}

export function ExplainTree({ label, nodes, defaultExpanded = 'all', expandedKeys, onExpandedChange, labels }: ExplainTreeProps) {
  const words = useMemo<Words>(() => ({ ...defaultExplainLabels, ...labels }), [labels]);
  const items = useMemo(() => [...nodes], [nodes]);
  const open = useMemo(() => (defaultExpanded === 'all' ? [...allExplainIds(nodes)] : []), [defaultExpanded, nodes]);
  if (nodes.length === 0)
    return (
      <p role="status" {...stylex.props(s.empty)}>
        {words.empty}
      </p>
    );
  return (
    <Tree
      aria-label={label}
      items={items}
      selectionMode="none"
      {...(expandedKeys ? { expandedKeys } : { defaultExpandedKeys: open })}
      onExpandedChange={(keys) => onExpandedChange?.(new Set([...keys].map(String)))}
      className={stylex.props(s.tree).className ?? ''}
    >
      {(node: ExplainNode) => <Node node={node} words={words} />}
    </Tree>
  );
}
