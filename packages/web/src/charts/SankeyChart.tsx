import type { SankeyChartLabels } from '@moabualruz/rice-ui-core/i18n';
import { formatMessage, useLabels } from '@moabualruz/rice-ui-core/i18n';
import { t } from '@moabualruz/rice-ui-tokens/tokens.stylex';
import * as stylex from '@stylexjs/stylex';
import { type ReactNode, useState } from 'react';

import { Disclosure } from '../layout/Disclosure';
import { Button } from '../ui/Button';
import { Icon } from '../ui/Icon';

export type { SankeyChartLabels } from '@moabualruz/rice-ui-core/i18n';

export type SankeyChartNode = { id: string; label: string };
export type SankeyChartLink = { id: string; source: string; target: string; value: string };
export type SankeyChartSelection = { kind: 'node' | 'link'; id: string };

export type SankeyChartPlot = {
  selection: SankeyChartSelection | undefined;
  activateNode: (id: string) => void;
  activateLink: (id: string) => void;
  clearSelection: () => void;
};

export type SankeyChartProps = {
  label: string;
  nodes: readonly SankeyChartNode[];
  links: readonly SankeyChartLink[];
  selection?: SankeyChartSelection;
  onChange?: (selection: SankeyChartSelection | undefined) => void;
  /** Render the visual plot without focusable children. The data disclosure supplies keyboard interaction. */
  renderPlot: (plot: SankeyChartPlot) => ReactNode;
  labels?: Partial<SankeyChartLabels>;
};

const s = stylex.create({
  figure: { display: 'grid', gap: t.sp3, margin: 0, minWidth: 0 },
  plot: { minWidth: 0 },
  data: { display: 'grid', gap: t.sp3 },
  list: { display: 'flex', flexWrap: 'wrap', gap: t.sp2, listStyle: 'none', margin: 0, padding: 0, overflowWrap: 'anywhere' },
});

export function SankeyChart({ label, nodes, links, selection, onChange, renderPlot, labels }: SankeyChartProps) {
  const words = useLabels('sankeyChart', labels);
  const [open, setOpen] = useState(false);
  const byId = new Map(nodes.map((node) => [node.id, node.label]));
  const visibleLinks = links.filter(({ source, target }) => byId.has(source) && byId.has(target));
  const isSelected = (kind: SankeyChartSelection['kind'], id: string) => selection?.kind === kind && selection.id === id;
  const activate = (kind: SankeyChartSelection['kind'], id: string) => onChange?.(isSelected(kind, id) ? undefined : { kind, id });
  const activateNode = (id: string) => {
    if (byId.has(id)) activate('node', id);
  };
  const activateLink = (id: string) => {
    if (visibleLinks.some((link) => link.id === id)) activate('link', id);
  };
  const clearSelection = () => onChange?.(undefined);

  return (
    <figure aria-label={label} {...stylex.props(s.figure)}>
      {nodes.length === 0 ? (
        <p role="status">{words.empty}</p>
      ) : (
        <>
          <div {...stylex.props(s.plot)} aria-hidden="true">
            {renderPlot({ selection, activateNode, activateLink, clearSelection })}
          </div>
          <Disclosure title={words.data} isExpanded={open} onExpandedChange={setOpen}>
            {open && (
              <div {...stylex.props(s.data)}>
                <ul aria-label={words.nodes} {...stylex.props(s.list)}>
                  {nodes.map(({ id, label: nodeLabel }) => (
                    <li key={id}>
                      {onChange ? (
                        <Button aria-pressed={isSelected('node', id)} onPress={() => activateNode(id)}>
                          {isSelected('node', id) && <Icon name="i-check" />}
                          {nodeLabel}
                        </Button>
                      ) : (
                        nodeLabel
                      )}
                    </li>
                  ))}
                </ul>
                {visibleLinks.length > 0 && (
                  <ul aria-label={words.links} {...stylex.props(s.list)}>
                    {visibleLinks.map(({ id, source, target, value }) => {
                      const text = formatMessage(words.link, { source: byId.get(source) ?? '', target: byId.get(target) ?? '', value });
                      return (
                        <li key={id}>
                          {onChange ? (
                            <Button aria-pressed={isSelected('link', id)} onPress={() => activateLink(id)}>
                              {isSelected('link', id) && <Icon name="i-check" />}
                              {text}
                            </Button>
                          ) : (
                            text
                          )}
                        </li>
                      );
                    })}
                  </ul>
                )}
                {onChange && (
                  <div>
                    <Button isDisabled={!selection} onPress={clearSelection}>
                      {words.clearSelection}
                    </Button>
                  </div>
                )}
              </div>
            )}
          </Disclosure>
        </>
      )}
    </figure>
  );
}
