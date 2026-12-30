import { fireEvent, render, screen } from '@testing-library/react-native';
import { BarChart, Histogram, StackedRatioBar } from '../index';
import { LineChart } from '../LineChart';

const labels = ['Mon', 'Tue', 'Wed'];
const series = [
  { name: 'open', values: [10, 12, 9] },
  { name: 'blocked', values: [3, 4, 5], dash: true },
];

describe('LineChart with series', () => {
  test('one image element names the chart and says its summary; the legend names each series', async () => {
    await render(<LineChart label="Open vs blocked" labels={labels} series={series} yTitle="items" xTitle="day" />);
    const image = screen.getByLabelText(/^Open vs blocked\. /);
    expect(image.props.role).toBe('img');
    expect(image.props.accessibilityLabel).toContain('Open vs blocked: 2 series, 3 points.');
    expect(image.props.accessibilityLabel).toContain('open went from 10 to 9, lowest 9, highest 12 at Tue.');
    expect(screen.getByText('open')).toBeOnTheScreen();
    expect(screen.getByText('blocked')).toBeOnTheScreen();
  });

  test('a product summary replaces the generated one, and the visible summary is hidden from assistive technology', async () => {
    await render(<LineChart label="Work" labels={labels} series={series} yTitle="items" xTitle="day" summary="Blocked work is rising." />);
    expect(screen.getByLabelText('Work. Blocked work is rising.')).toBeOnTheScreen();
    expect(screen.getByText('Blocked work is rising.', { includeHiddenElements: true }).props.accessibilityElementsHidden).toBe(true);
  });

  test('the toggle swaps the drawing for a table whose rows are reachable text, and back', async () => {
    await render(<LineChart label="Open vs blocked" labels={labels} series={series} yTitle="" xTitle="day" />);
    expect(screen.queryByTestId('chart-table')).toBeNull();
    const toggle = screen.getByRole('button', { name: 'View as table' });
    expect(toggle.props.accessibilityState.expanded).toBe(false);
    await fireEvent.press(toggle);
    expect(screen.getByTestId('chart-table')).toBeOnTheScreen();
    expect(screen.getByLabelText('day, open, blocked')).toBeOnTheScreen();
    expect(screen.getByLabelText('Tue: open 12, blocked 4')).toBeOnTheScreen();
    expect(screen.queryByLabelText(/^Open vs blocked\. /)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'View as chart' }));
    expect(screen.getByLabelText(/^Open vs blocked\. /)).toBeOnTheScreen();
  });

  test('an unknown reading is Unknown in the table and counted in the summary, never zero', async () => {
    await render(<LineChart label="Latency" labels={['a', 'b', 'c']} series={[{ name: 'p50', values: [1, null, 3] }]} yTitle="ms" xTitle="step" />);
    expect(screen.getByLabelText(/p50 has 1 unknown reading\./)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'View as table' }));
    expect(screen.getByLabelText('b: p50 Unknown')).toBeOnTheScreen();
  });

  test('bands are in the legend with their range, a long series is thinned for drawing, and the table is capped with a note', async () => {
    const n = 2000;
    await render(
      <LineChart
        label="Signal"
        labels={Array.from({ length: n }, (_, i) => `t${i}`)}
        series={[{ name: 'sig', values: Array.from({ length: n }, (_, i) => 50 + Math.round(Math.sin(i / 40) * 30)) }]}
        bands={[{ id: 'w', name: 'Watch', from: 70, to: 85, tone: 'warn' }]}
        yTitle="level"
        xTitle="time"
        maxPoints={200}
      />,
    );
    expect(screen.getByText('Watch (70 to 85)')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'View as table' }));
    expect(screen.getByText('Showing the first 200 of 2000 rows.')).toBeOnTheScreen();
  });

  test('a series that does not match its labels, or a reversed band, is refused', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    await expect(render(<LineChart label="x" labels={labels} series={[{ name: 'a', values: [1] }]} yTitle="" xTitle="" />)).rejects.toThrow(/1 values for 3 labels/);
    await expect(render(<LineChart label="x" labels={labels} series={series} bands={[{ id: 'b', name: 'bad', from: 5, to: 1 }]} yTitle="" xTitle="" />)).rejects.toThrow(
      /from below to/,
    );
    spy.mockRestore();
  });
});

describe('LineChart with the deprecated values input', () => {
  test('it is normalized to the one series chart and drawn bare: the image element named by the takeaway alone is its only stop', async () => {
    await render(<LineChart accessibilityLabel="Build time fell from 9 to 3 minutes" values={[9, 7, 3]} labels={['Mon', 'Tue']} width={300} />);
    const image = screen.getByLabelText('Build time fell from 9 to 3 minutes');
    expect(image.props.role).toBe('img');
    expect(screen.queryByTestId('chart-frame')).toBeNull();
    expect(screen.queryByText('Build time fell from 9 to 3 minutes', { includeHiddenElements: true })).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByText('Value')).toBeNull();
    // The drawing is still the one series, one point per value.
    expect(screen.getAllByTestId('line-point', { includeHiddenElements: true })).toHaveLength(3);
  });
});

describe('BarChart', () => {
  test('grouped and stacked draw an image element with the summary; unknown is Unknown in the table; patterns differ per series in the legend', async () => {
    const { rerender } = await render(
      <BarChart
        label="Runs"
        labels={['Mon', 'Tue']}
        series={[
          { name: 'pass', values: [8, null] },
          { name: 'fail', values: [1, 3] },
        ]}
        yTitle="runs"
        xTitle="day"
      />,
    );
    expect(screen.getByLabelText(/^Runs\. Runs: 2 series, 2 points\./).props.role).toBe('img');
    expect(screen.getByLabelText(/pass has 1 unknown reading\./)).toBeOnTheScreen();
    await rerender(
      <BarChart
        label="Runs"
        labels={['Mon', 'Tue']}
        mode="stack"
        series={[
          { name: 'pass', values: [8, 6] },
          { name: 'fail', values: [1, 3] },
        ]}
        yTitle="runs"
        xTitle="day"
      />,
    );
    await fireEvent.press(screen.getByRole('button', { name: 'View as table' }));
    expect(screen.getByLabelText('Mon: pass 8, fail 1')).toBeOnTheScreen();
  });

  test('every series below zero stays inside a diverging chart and beside the others', async () => {
    await render(
      <BarChart label="Runs" labels={['Mon']} mode="diverge" series={[1, 1, 100].map((v, i) => ({ name: `s${i}`, values: [v] }))} yTitle="runs" xTitle="day" height={200} />,
    );
    const [, first, second] = screen.getAllByTestId('bar', { includeHiddenElements: true }).map((r) => r.props as { x: number; y: number; width: number; height: number });
    expect((second?.y ?? 0) + (second?.height ?? 0)).toBeLessThan(200);
    expect(second?.x).toBeGreaterThanOrEqual((first?.x ?? 0) + (first?.width ?? 0));
  });

  test('diverge draws the first series above zero and the second below it, reads both sides as amounts, and keeps bands in the legend only', async () => {
    const diverging = [
      { name: 'pass', values: [8, 6] },
      { name: 'fail', values: [2, null] },
    ];
    const { rerender } = await render(
      <BarChart
        label="Runs"
        labels={['Mon', 'Tue']}
        mode="diverge"
        series={diverging}
        yTitle="runs"
        xTitle="day"
        bands={[{ id: 'slo', name: 'Over the target', from: 6, to: 10, tone: 'danger' }]}
      />,
    );
    const hidden = { includeHiddenElements: true };
    const bars = screen.getAllByTestId('bar', hidden).map((r) => r.props as { x: number; y: number; height: number });
    const [pass, fail, tuePass] = bars;
    expect(bars).toHaveLength(3);
    // The zero line is where the first series ends and the second starts; both bars share the step's full width.
    const zero = (pass?.y ?? 0) + (pass?.height ?? 0);
    expect(fail?.y).toBeCloseTo(zero, 5);
    expect(fail?.height).toBeGreaterThan(0);
    expect(fail?.x).toBe(pass?.x);
    expect((tuePass?.y ?? 0) + (tuePass?.height ?? 0)).toBeCloseTo(zero, 5);
    // The axis reads the side below zero as a positive amount, the unknown reading is a "?" and the band is not drawn.
    const text = (n: { props: { content?: string | null }; children: unknown[] }) => n.props.content ?? (n.children[0] as { props: { content: string } }).props.content;
    expect(screen.getAllByTestId('tick', hidden).map(text)).toEqual(['10', '5', '5']);
    expect(screen.getAllByTestId('bar-unknown', hidden)).toHaveLength(1);
    expect(screen.queryAllByTestId('band', hidden)).toHaveLength(0);
    expect(screen.getByText('Over the target (6 to 10)')).toBeOnTheScreen();
    // The image element and the table read the same values as the other modes, as on web.
    expect(screen.getByLabelText(/^Runs\. Runs: 2 series, 2 points\./).props.role).toBe('img');
    await fireEvent.press(screen.getByRole('button', { name: 'View as table' }));
    expect(screen.getByLabelText('Mon: pass 8, fail 2')).toBeOnTheScreen();
    expect(screen.getByLabelText('Tue: pass 6, fail Unknown')).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole('button', { name: 'View as chart' }));
    // The same bands are drawn behind the bars in the other modes.
    await rerender(
      <BarChart
        label="Runs"
        labels={['Mon', 'Tue']}
        series={diverging}
        yTitle="runs"
        xTitle="day"
        bands={[{ id: 'slo', name: 'Over the target', from: 6, to: 10, tone: 'danger' }]}
      />,
    );
    expect(screen.getAllByTestId('band', hidden)).toHaveLength(1);
  });
});

describe('Histogram', () => {
  test('it bins the values and says how many were left out and how many unknown', async () => {
    await render(<Histogram label="Build time" xTitle="Seconds" values={[1, 2, 2, 3, 9, 50, null]} min={0} max={10} bins={5} unit=" s" />);
    const label = screen.getByLabelText(/^Build time\. /).props.accessibilityLabel as string;
    expect(label).toContain('5 values in 5 bins. The most values, 3, are in 2 s to 4 s.');
    expect(label).toContain('1 outside the range.');
    expect(label).toContain('1 unknown.');
  });

  test('no data says so', async () => {
    await render(<Histogram label="Build time" xTitle="Seconds" values={[]} />);
    expect(screen.getByLabelText(/No data\./)).toBeOnTheScreen();
  });
});

describe('StackedRatioBar', () => {
  test('one image element names each part with count and percent, keeps unknown apart inside the denominator, and says the whole', async () => {
    const { rerender } = await render(
      <StackedRatioBar
        label="Checks"
        segments={[
          { id: 'p', label: 'Passed', count: 42 },
          { id: 'f', label: 'Failed', count: 5 },
        ]}
        unknown={3}
      />,
    );
    expect(screen.getByLabelText('Checks: 42 Passed (84%), 5 Failed (10%), 3 Unknown (6%) of 50').props.role).toBe('img');
    await rerender(<StackedRatioBar label="Checks" segments={[{ id: 'p', label: 'Passed', count: 40 }]} unknown={4} total={80} />);
    expect(screen.getByLabelText('Checks: 40 Passed (50%), 4 Unknown (5%) of 80')).toBeOnTheScreen();
    await rerender(<StackedRatioBar label="Checks" segments={[{ id: 'p', label: 'Passed', count: 0 }]} />);
    expect(screen.getByLabelText('Checks: 0 Passed (0%) of 0')).toBeOnTheScreen();
  });
});
