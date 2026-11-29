import { render, screen } from '@testing-library/react-native';

import { LineChart } from './LineChart';

test('the chart is one image element named with its takeaway, and its drawing is hidden from assistive technology', async () => {
  await render(<LineChart accessibilityLabel="Build time fell from 9 to 3 minutes over 5 days" values={[9, 7, 6, 4, 3]} labels={['M', 'T', 'W', 'T', 'F']} />);
  expect(screen.getByRole('img', { name: 'Build time fell from 9 to 3 minutes over 5 days' })).toBeOnTheScreen();
});

test('a single value and a flat series render without dividing by zero', async () => {
  await render(
    <>
      <LineChart accessibilityLabel="one" values={[5]} />
      <LineChart accessibilityLabel="flat" values={[0, 0, 0]} />
    </>,
  );
  expect(screen.getByRole('img', { name: 'one' })).toBeOnTheScreen();
  expect(screen.getByRole('img', { name: 'flat' })).toBeOnTheScreen();
});

test('the deprecated input is one screen reader stop: no table toggle, legend or visible summary', async () => {
  await render(<LineChart accessibilityLabel="Build time fell from 9 to 3 minutes" values={[9, 7, 3]} />);
  expect(screen.getByRole('img', { name: 'Build time fell from 9 to 3 minutes' })).toBeOnTheScreen();
  expect(screen.queryByRole('button')).toBeNull();
  expect(screen.queryByTestId('chart-legend')).toBeNull();
  expect(screen.queryByText('Value')).toBeNull();
});

test('negative readings extend the scale below zero and are drawn inside the plot', async () => {
  const height = 180;
  await render(<LineChart accessibilityLabel="Balance dipped below zero" values={[4, -6, 2]} height={height} />);
  const hidden = { includeHiddenElements: true };
  const text = (n: { props: { content?: string | null }; children: unknown[] }) => n.props.content ?? (n.children[0] as { props: { content: string } }).props.content;
  expect(screen.getAllByTestId('line-tick', hidden).map(text)).toEqual(['-10', '0', '5']);
  const ys = screen.getAllByTestId('line-point', hidden).map((p) => p.props.cy as number);
  expect(ys).toHaveLength(3);
  for (const cy of ys) {
    expect(cy).toBeGreaterThanOrEqual(14);
    expect(cy).toBeLessThanOrEqual(height - 26);
  }
  expect(ys[1]).toBeGreaterThan(ys[0] as number);
});

test('a tick too close to zero to read apart is dropped, and the deprecated drawing keeps its size and has no y title', async () => {
  await render(<LineChart accessibilityLabel="Mostly positive" values={[1000, -1]} />);
  const hidden = { includeHiddenElements: true };
  const text = (n: { props: { content?: string | null }; children: unknown[] }) => n.props.content ?? (n.children[0] as { props: { content: string } }).props.content;
  expect(screen.getAllByTestId('line-tick', hidden).map(text)).toEqual(['0', '2000']);
  const image = screen.getByRole('img', { name: 'Mostly positive' });
  expect(image.props.style).toEqual({ alignSelf: 'flex-start' });
  expect(screen.queryByText('Value', hidden)).toBeNull();
});

test('bands on a negative scale are clamped to the plot', async () => {
  const height = 180;
  await render(
    <LineChart
      label="Balance"
      labels={['a', 'b', 'c']}
      series={[{ name: 'balance', values: [4, -6, 2] }]}
      yTitle=""
      xTitle=""
      height={height}
      bands={[
        { id: 'low', name: 'Overdrawn', from: -8, to: -2 },
        { id: 'deep', name: 'Deep', from: -50, to: -9 },
      ]}
    />,
  );
  const [low, deep] = screen.getAllByTestId('line-band', { includeHiddenElements: true }).map((r) => r.props as { y: number; height: number });
  expect(low?.height).toBeGreaterThan(0);
  expect((deep?.y ?? 0) + (deep?.height ?? 0)).toBeLessThanOrEqual(height - 26 + 1e-6);
});
