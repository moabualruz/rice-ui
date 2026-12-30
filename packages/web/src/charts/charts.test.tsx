import type { LineChartSeriesProps } from '@moabualruz/rice-ui-core/contracts';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test } from 'vitest';

import { a11yViolations } from '../test/axe';
import { BarChart } from './BarChart';
import { Histogram } from './Histogram';
import { LineChart } from './LineChart';
import { StackedRatioBar } from './StackedRatioBar';

const labels = ['Mon', 'Tue', 'Wed'];
const series = [
  { name: 'open', values: [10, 12, 9], color: 'var(--info)', area: true },
  { name: 'blocked', values: [3, 4, 5], color: 'var(--danger)', dash: true },
];
const line = (props: Partial<LineChartSeriesProps> = {}) => <LineChart label="Open vs blocked" labels={labels} yTitle="items" xTitle="day" series={series} {...props} />;

test('a line chart is a named figure with a text summary, a plot named by its axes and a legend with a marker shape per series', () => {
  const { container } = render(line());
  const figure = screen.getByRole('figure', { name: 'Open vs blocked' });
  expect(figure).toHaveTextContent('Open vs blocked: 2 series, 3 points.');
  expect(figure).toHaveTextContent('open went from 10 to 9, lowest 9, highest 12 at Tue.');
  expect(within(figure).getByRole('group', { name: 'Open vs blocked, items by day' })).toBeInTheDocument();
  expect([...container.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['open', 'blocked']);
  expect(container.querySelector('li [data-marker="circle"]')).not.toBeNull();
  expect(container.querySelector('li [data-marker="square"]')).not.toBeNull();
  expect(container.querySelector('path[style*="stroke-dasharray"]')).not.toBeNull();
  expect(figure).toHaveTextContent('9 open');
  expect(figure).toHaveTextContent('5 blocked');
});

test('the deprecated values input draws the shared chart: one "Value" series, named by the takeaway, with no summary', async () => {
  const user = userEvent.setup();
  const { container } = render(<LineChart accessibilityLabel="Build time fell from 9 to 3 minutes" values={[9, 7, 3]} labels={['Mon']} width={300} />);
  const figure = screen.getByRole('figure', { name: 'Build time fell from 9 to 3 minutes' });
  expect(within(figure).getByRole('group', { name: 'Build time fell from 9 to 3 minutes, Value by Step' })).toBeInTheDocument();
  expect(container.querySelector('figcaption p')).toBeNull();
  expect([...container.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['Value']);
  await user.click(screen.getByRole('button', { name: 'View as table' }));
  expect(screen.getByRole('row', { name: 'Mon 9' })).toBeInTheDocument();
  expect(screen.getByRole('row', { name: '3 3' })).toBeInTheDocument();
  expect(await a11yViolations()).toEqual([]);
});

test('negative readings extend the scale below zero and are drawn inside the plot, as on native', () => {
  const { container } = render(<LineChart accessibilityLabel="Balance dipped below zero" values={[4, -6, 2]} />);
  expect([...container.querySelectorAll('[data-axis-value]')].map((t) => t.textContent)).toEqual(['-10', '0', '5']);
  const ys = [...container.querySelectorAll('path')]
    .map((p) => p.getAttribute('d') ?? '')
    .filter((d) => d.startsWith('M'))
    .flatMap((d) => [...d.matchAll(/[ML](-?[\d.]+) (-?[\d.]+)/g)].map((m) => Number(m[2])));
  expect(ys.length).toBeGreaterThan(0);
  for (const y of ys) {
    expect(y).toBeGreaterThanOrEqual(22);
    expect(y).toBeLessThanOrEqual(260 - 40);
  }
});

test('bands on a negative scale are clamped to the plot: below zero they keep their height, past the bottom they stop at it', () => {
  const { container } = render(
    <LineChart
      label="Balance"
      labels={['a', 'b', 'c']}
      series={[{ name: 'balance', values: [4, -6, 2] }]}
      yTitle=""
      xTitle=""
      bands={[
        { id: 'low', name: 'Overdrawn', from: -8, to: -2 },
        { id: 'deep', name: 'Deep', from: -50, to: -9 },
      ]}
    />,
  );
  const rect = (id: string) => container.querySelector(`[data-band="${id}"] rect`) as SVGRectElement;
  expect(Number(rect('low').getAttribute('height'))).toBeGreaterThan(0);
  const deep = rect('deep');
  expect(Number(deep.getAttribute('y')) + Number(deep.getAttribute('height'))).toBeLessThanOrEqual(260 - 40 + 1e-6);
});

test('the histogram y title defaults to the count word', () => {
  const { container } = render(<Histogram label="Build time" xTitle="Seconds" values={[1, 2, 3]} words={{ count: 'Anzahl' }} />);
  expect([...container.querySelectorAll('text')].some((t) => t.textContent === 'Anzahl')).toBe(true);
});

test('a product summary replaces the generated one', () => {
  render(line({ summary: 'Blocked work is rising while open work is flat.' }));
  const figure = screen.getByRole('figure');
  expect(figure).toHaveTextContent('Blocked work is rising while open work is flat.');
  expect(figure).not.toHaveTextContent('2 series');
});

test('the plot is one tab stop; arrows, Home and End move between steps, and every step is read with all its values', async () => {
  const user = userEvent.setup();
  render(line());
  const steps = screen.getAllByRole('img', { name: /: open / });
  expect(steps.map((s) => s.getAttribute('aria-label'))).toEqual(['Mon: open 10, blocked 3', 'Tue: open 12, blocked 4', 'Wed: open 9, blocked 5']);
  expect(steps.map((s) => s.getAttribute('tabindex'))).toEqual(['0', '-1', '-1']);
  steps[0]?.focus();
  await user.keyboard('{ArrowRight}');
  expect(steps[1]).toHaveFocus();
  expect(steps.map((s) => s.getAttribute('tabindex'))).toEqual(['-1', '0', '-1']);
  await user.keyboard('{End}');
  expect(steps[2]).toHaveFocus();
  await user.keyboard('{ArrowRight}');
  expect(steps[2]).toHaveFocus();
  await user.keyboard('{Home}');
  expect(steps[0]).toHaveFocus();
  await user.keyboard('{ArrowLeft}');
  expect(steps[0]).toHaveFocus();
  await user.keyboard('x');
});

test('the table toggle swaps the drawing for a table with a caption, headers and every row, and back', async () => {
  const user = userEvent.setup();
  render(line());
  const button = screen.getByRole('button', { name: 'View as table' });
  expect(button).toHaveAttribute('aria-pressed', 'false');
  await user.click(button);
  const table = screen.getByRole('table', { name: 'Open vs blocked, data table' });
  expect(
    within(table)
      .getAllByRole('columnheader')
      .map((h) => h.textContent),
  ).toEqual(['day', 'open', 'blocked']);
  expect(within(table).getAllByRole('row')).toHaveLength(4);
  expect(within(table).getByRole('rowheader', { name: 'Tue' })).toBeInTheDocument();
  expect(screen.queryByRole('group', { name: /items by day/ })).toBeNull();
  await user.click(screen.getByRole('button', { name: 'View as chart' }));
  expect(screen.queryByRole('table')).toBeNull();
  expect(screen.getByRole('group', { name: /items by day/ })).toBeInTheDocument();
});

test('an unknown reading breaks the line, is read as unknown and is Unknown in the table, never zero', async () => {
  const user = userEvent.setup();
  const { container } = render(line({ labels: ['a', 'b', 'c', 'd'], series: [{ name: 'p50', values: [1, null, 3, 4], color: 'var(--info)' }] }));
  const d = container.querySelector('path[data-plot-data]')?.getAttribute('d') ?? '';
  expect(d.match(/M/g)).toHaveLength(2);
  expect(screen.getByRole('img', { name: 'b: p50 unknown' })).toBeInTheDocument();
  expect(screen.getByRole('figure')).toHaveTextContent('p50 has 1 unknown reading.');
  await user.click(screen.getByRole('button', { name: 'View as table' }));
  expect(screen.getByRole('cell', { name: 'Unknown' })).toBeInTheDocument();
  expect(screen.queryByRole('cell', { name: '0' })).toBeNull();
});

test('bands are drawn behind the plot, named in the legend with their range, and refused when reversed', () => {
  const bands = [{ id: 'warn', name: 'Watch', from: 70, to: 85, tone: 'warn' as const }];
  const { container } = render(line({ series: [{ name: 'disk', values: [50, 75, 90], color: 'var(--info)' }], bands }));
  expect(container.querySelector('[data-band="warn"]')).not.toBeNull();
  expect(screen.getByText('Watch (70 to 85)')).toBeInTheDocument();
  expect(() => render(line({ bands: [{ id: 'x', name: 'bad', from: 5, to: 1 }] }))).toThrow(/from below to/);
});

test('a series that does not match its labels is refused with the stable error', () => {
  expect(() => render(line({ series: [{ name: 'a', values: [1] }] }))).toThrow(/1 values for 3 labels/);
});

test('maxPoints holds for every line of a chart with several series', () => {
  const n = 5000;
  const { container } = render(
    <LineChart
      label="Signals"
      labels={Array.from({ length: n }, (_, i) => `t${i}`)}
      yTitle="level"
      xTitle="time"
      series={[0, 7, 13].map((shift) => ({ name: `s${shift}`, values: Array.from({ length: n }, (_, i) => Math.sin((i + shift) / 3) * 50) }))}
      maxPoints={100}
    />,
  );
  const lines = [...container.querySelectorAll('path[data-plot-data]')].map((p) => (p.getAttribute('d')?.match(/[ML]/g) ?? []).length);
  expect(lines).toHaveLength(3);
  for (const points of lines) expect(points).toBeLessThanOrEqual(100);
});

test('10,000 points are thinned for drawing, the table is capped with a note, and the summary reads the full series', async () => {
  const user = userEvent.setup();
  const n = 10_000;
  const big = Array.from({ length: n }, (_, i) => 50 + Math.round(Math.sin(i / 40) * 30 + (i === 4000 ? 90 : 0)));
  render(
    <LineChart
      label="Signal"
      labels={Array.from({ length: n }, (_, i) => `t${i}`)}
      series={[{ name: 'sig', values: big, color: 'var(--info)' }]}
      yTitle="v"
      xTitle="t"
      maxPoints={300}
    />,
  );
  const steps = screen.getAllByRole('img', { name: /^t\d+: sig / });
  expect(steps.length).toBeLessThanOrEqual(300);
  expect(steps.length).toBeGreaterThan(150);
  expect(screen.getByRole('img', { name: 't4000: sig 125' })).toBeInTheDocument();
  expect(screen.getByRole('figure')).toHaveTextContent('Signal: 1 series, 10000 points.');
  await user.click(screen.getByRole('button', { name: 'View as table' }));
  expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(1001);
  expect(screen.getByText('Showing the first 1000 of 10000 rows.')).toBeInTheDocument();
});

test('bars: grouped, stacked and diverging, a pattern per series in the legend, unknown as a question mark and no bar', () => {
  const s3 = [
    { name: 'pass', values: [8, 6], color: 'var(--success)' },
    { name: 'fail', values: [1, 3], color: 'var(--danger)' },
    { name: 'skip', values: [1, null], color: 'var(--info)' },
  ];
  const { container, rerender } = render(<BarChart label="runs" labels={['Mon', 'Tue']} series={s3} yTitle="runs" xTitle="day" />);
  expect(container.querySelectorAll('rect[data-plot-data]')).toHaveLength(5);
  expect(container.querySelectorAll('[data-unknown]')).toHaveLength(1);
  expect(container.querySelectorAll('pattern').length).toBeGreaterThanOrEqual(2);
  expect(screen.getByRole('img', { name: 'Tue: pass 6, fail 3, skip unknown' })).toBeInTheDocument();
  rerender(<BarChart label="runs" labels={['Mon', 'Tue']} series={s3} yTitle="runs" xTitle="day" mode="stack" />);
  expect([...container.querySelectorAll('rect[data-plot-data]')].every((r) => Number(r.getAttribute('height')) > 0)).toBe(true);
  rerender(<BarChart label="runs" labels={['Mon', 'Tue']} series={s3.slice(0, 2)} yTitle="runs" xTitle="day" mode="diverge" />);
  const [pass, fail] = [...container.querySelectorAll('rect[data-plot-data]')];
  const zero = Number(pass?.getAttribute('y')) + Number(pass?.getAttribute('height'));
  expect(Number(fail?.getAttribute('y'))).toBeCloseTo(zero, 0);
});

test('every series below zero stays inside a diverging chart and beside the others', () => {
  const s4 = [1, 1, 100].map((v, i) => ({ name: `s${i}`, values: [v] }));
  const { container } = render(<BarChart label="runs" labels={['Mon']} series={s4} yTitle="runs" xTitle="day" mode="diverge" />);
  const height = Number(container.querySelector('svg[role="group"]')?.getAttribute('viewBox')?.split(' ')[3]);
  const [, first, second] = [...container.querySelectorAll('rect[data-plot-data]')].map((r) => ['x', 'y', 'width', 'height'].map((a) => Number(r.getAttribute(a))));
  expect((second?.[1] ?? 0) + (second?.[3] ?? 0)).toBeLessThan(height);
  expect(second?.[0]).toBeGreaterThanOrEqual((first?.[0] ?? 0) + (first?.[2] ?? 0));
});

test('a bar chart steps by keyboard like a line chart and has the table toggle', async () => {
  const user = userEvent.setup();
  render(<BarChart label="runs" labels={['Mon', 'Tue']} series={[{ name: 'pass', values: [8, 6], color: 'var(--success)' }]} yTitle="runs" xTitle="day" unit=" runs" />);
  const steps = screen.getAllByRole('img', { name: /: pass / });
  steps[0]?.focus();
  await user.keyboard('{ArrowRight}');
  expect(steps[1]).toHaveFocus();
  expect(steps[1]).toHaveAttribute('aria-label', 'Tue: pass 6 runs');
  await user.click(screen.getByRole('button', { name: 'View as table' }));
  expect(screen.getByRole('table')).toBeInTheDocument();
});

test('a histogram bins the values, says how many it left out and how many were unknown, and has a table', async () => {
  const user = userEvent.setup();
  render(<Histogram label="Build time" xTitle="Seconds" values={[1, 2, 2, 3, 9, 50, null]} min={0} max={10} bins={5} unit=" s" />);
  const figure = screen.getByRole('figure', { name: 'Build time' });
  expect(figure).toHaveTextContent('5 values in 5 bins. The most values, 3, are in 2 s to 4 s.');
  expect(figure).toHaveTextContent('1 outside the range.');
  expect(figure).toHaveTextContent('1 unknown.');
  expect(screen.getByRole('img', { name: '0 s to 2 s: Count 1' })).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'View as table' }));
  expect(within(screen.getByRole('table')).getAllByRole('row')).toHaveLength(6);
});

test('a histogram with no data says so and draws no bars', () => {
  const { container } = render(<Histogram label="Build time" xTitle="Seconds" values={[]} />);
  expect(screen.getByRole('figure')).toHaveTextContent('No data.');
  expect(container.querySelectorAll('rect[data-plot-data]')).toHaveLength(0);
});

test('a stacked ratio bar lists each part with its count and percent, keeps unknown apart inside the denominator, and says the whole', () => {
  const { container, rerender } = render(
    <StackedRatioBar
      label="Checks"
      segments={[
        { id: 'p', label: 'Passed', count: 42 },
        { id: 'f', label: 'Failed', count: 5 },
      ]}
      unknown={3}
    />,
  );
  const items = [...container.querySelectorAll('li')].map((li) => li.textContent);
  expect(items).toEqual(['Passed 42 (84%)', 'Failed 5 (10%)', 'Unknown 3 (6%)']);
  expect(screen.getByRole('figure', { name: 'Checks' })).toHaveTextContent('of 50');
  expect(container.querySelector('[data-segment="__unknown"]')).not.toBeNull();
  rerender(<StackedRatioBar label="Checks" segments={[{ id: 'p', label: 'Passed', count: 40 }]} unknown={4} total={80} />);
  expect(screen.getByRole('figure')).toHaveTextContent('of 80');
  expect([...container.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['Passed 40 (50%)', 'Unknown 4 (5%)']);
  rerender(<StackedRatioBar label="Checks" segments={[{ id: 'p', label: 'Passed', count: 0 }]} />);
  expect(screen.getByRole('figure')).toHaveTextContent('of 0');
  expect(container.querySelector('li')?.textContent).toBe('Passed 0 (0%)');
});

test('axe finds no violations in any chart, and with the table showing', async () => {
  const user = userEvent.setup();
  render(
    <div>
      {line({ bands: [{ id: 'w', name: 'Watch', from: 5, to: 8 }] })}
      <BarChart
        label="runs"
        labels={['Mon', 'Tue']}
        series={[
          { name: 'pass', values: [8, null], color: 'var(--success)' },
          { name: 'fail', values: [1, 3], color: 'var(--danger)' },
        ]}
        yTitle="runs"
        xTitle="day"
        mode="stack"
      />
      <Histogram label="Build time" xTitle="Seconds" values={[1, 2, 3, 4, 9]} />
      <StackedRatioBar label="Checks" segments={[{ id: 'p', label: 'Passed', count: 4 }]} unknown={1} />
    </div>,
  );
  expect(await a11yViolations()).toEqual([]);
  await user.click(screen.getAllByRole('button', { name: 'View as table' })[0] as HTMLElement);
  expect(await a11yViolations()).toEqual([]);
});

test('an area closes inside each run of known readings and never across a gap', () => {
  const { container } = render(line({ labels: ['a', 'b', 'c', 'd', 'e'], series: [{ name: 'disk', values: [1, 2, null, 4, 5], color: 'var(--info)', area: true }] }));
  const [area, stroke] = [...container.querySelectorAll('path[data-plot-data]')].map((p) => p.getAttribute('d') ?? '');
  expect(area?.match(/M/g)).toHaveLength(2);
  expect(area?.match(/Z/g)).toHaveLength(2);
  expect(stroke?.match(/M/g)).toHaveLength(2);
});
