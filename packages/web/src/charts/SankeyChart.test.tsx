import { MessageProvider } from '@moabualruz/rice-ui-core/i18n';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { SankeyChart, type SankeyChartPlot, type SankeyChartSelection } from './SankeyChart';

const nodes = [
  { id: 'a', label: 'Source' },
  { id: 'b', label: 'Destination' },
];
const links = [{ id: 'ab', source: 'a', target: 'b', value: '10 L' }];

test('pointer callbacks and keyboard controls share selection and clear behavior', async () => {
  const user = userEvent.setup();
  const renderPlot = vi.fn<(plot: SankeyChartPlot) => null>(() => null);
  function Controlled() {
    const [selection, setSelection] = useState<SankeyChartSelection>();
    return <SankeyChart label="Water flow" nodes={nodes} links={links} selection={selection} onChange={setSelection} renderPlot={renderPlot} />;
  }

  render(<Controlled />);
  expect(screen.getByRole('figure', { name: 'Water flow' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'View flow data' }));
  const link = screen.getByRole('button', { name: 'Source to Destination: 10 L' });
  link.focus();
  await user.keyboard('{Enter}');
  expect(link).toHaveAttribute('aria-pressed', 'true');
  expect(renderPlot.mock.lastCall?.[0].selection).toEqual({ kind: 'link', id: 'ab' });
  await user.keyboard(' ');
  expect(link).toHaveAttribute('aria-pressed', 'false');

  const node = screen.getByRole('button', { name: 'Source' });
  await user.click(node);
  expect(renderPlot.mock.lastCall?.[0].selection).toEqual({ kind: 'node', id: 'a' });
  await user.click(screen.getByRole('button', { name: 'Clear selection' }));
  expect(node).toHaveAttribute('aria-pressed', 'false');
  expect(await a11yViolations()).toEqual([]);
});

test('the renderer can activate the reported mark, but unknown ids cannot set selection', () => {
  let plot: SankeyChartPlot | undefined;
  const onChange = vi.fn();
  render(
    <SankeyChart
      label="Water flow"
      nodes={nodes}
      links={links}
      renderPlot={(input) => {
        plot = input;
        return null;
      }}
      onChange={onChange}
    />,
  );
  plot?.activateNode('a');
  plot?.activateLink('ab');
  plot?.activateNode('unknown');
  plot?.activateLink('unknown');
  plot?.clearSelection();
  expect(onChange.mock.calls).toEqual([[{ kind: 'node', id: 'a' }], [{ kind: 'link', id: 'ab' }], [undefined]]);
});

test('empty and read-only views honor provider words and local overrides', async () => {
  const user = userEvent.setup();
  const renderPlot = vi.fn(() => null);
  const { rerender } = render(
    <MessageProvider locale="pt" messages={{ 'sankeyChart.empty': 'Sem dados' }}>
      <SankeyChart label="Water flow" nodes={[]} links={[]} renderPlot={renderPlot} />
    </MessageProvider>,
  );
  expect(screen.getByRole('status')).toHaveTextContent('Sem dados');
  expect(renderPlot).not.toHaveBeenCalled();
  rerender(<SankeyChart label="Water flow" nodes={nodes} links={links} renderPlot={renderPlot} labels={{ data: 'Water measurements' }} />);
  await user.click(screen.getByRole('button', { name: 'Water measurements' }));
  expect(screen.getByRole('list', { name: 'Connections' })).toHaveTextContent('Source to Destination: 10 L');
  expect(screen.queryByRole('button', { name: 'Source' })).not.toBeInTheDocument();
});
