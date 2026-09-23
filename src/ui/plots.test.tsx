import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { BarChart, LineChart, nice } from './charts';

test('nice rounds an axis top to 1, 2 or 5 times a power of ten, never under 4', () => {
  expect(nice(0)).toBe(4);
  expect(nice(3)).toBe(5);
  expect(nice(7)).toBe(10);
  expect(nice(13)).toBe(20);
  expect(nice(41)).toBe(50);
  expect(nice(120)).toBe(200);
});

test('LineChart draws each series with a direct label on its latest value and a hover title per step', () => {
  const { container } = render(
    <LineChart
      label="Open vs blocked"
      labels={['1 Sep', '8 Sep', '15 Sep']}
      yTitle="items"
      xTitle="week of"
      series={[
        { name: 'open', values: [10, 12, 9], color: 'var(--info)', area: true },
        { name: 'blocked', values: [3, 4, 5], color: 'var(--danger)', dash: true },
      ]}
    />,
  );
  const svg = screen.getByRole('img', { name: 'Open vs blocked' });
  expect(svg).toHaveTextContent('items');
  expect(svg).toHaveTextContent('week of');
  expect(svg).toHaveTextContent('9 open');
  expect(svg).toHaveTextContent('5 blocked');
  expect([...container.querySelectorAll('title')].map((t) => t.textContent)).toEqual(['1 Sep: open 10, blocked 3', '8 Sep: open 12, blocked 4', '15 Sep: open 9, blocked 5']);
  // One area under the first series, and the dashed second line.
  expect(container.querySelectorAll('path[style*="opacity"]')).toHaveLength(1);
  expect(container.querySelector('path[style*="stroke-dasharray"]')).not.toBeNull();
});

test('BarChart groups, stacks and diverges, with a hover title per group', () => {
  const series = [
    { name: 'pass', values: [8, 6], color: 'var(--success)' },
    { name: 'fail', values: [1, 3], color: 'var(--danger)' },
  ];
  const { container, rerender } = render(<BarChart label="runs" labels={['Mon', 'Tue']} series={series} yTitle="runs" xTitle="day" />);
  expect(container.querySelectorAll('rect[rx]')).toHaveLength(4);
  expect([...container.querySelectorAll('title')].map((t) => t.textContent)).toEqual(['Mon: pass 8, fail 1', 'Tue: pass 6, fail 3']);

  rerender(<BarChart label="runs" labels={['Mon', 'Tue']} series={series} yTitle="runs" xTitle="day" mode="stack" />);
  const stacked = [...container.querySelectorAll('rect[rx]')].map((r) => Number(r.getAttribute('height')));
  expect(stacked.every((h) => h > 0)).toBe(true);

  rerender(<BarChart label="runs" labels={['Mon', 'Tue']} series={series} yTitle="runs" xTitle="day" mode="diverge" />);
  // Passes sit above the zero line and failures below it.
  const [pass, fail] = [...container.querySelectorAll('rect[rx]')];
  const zero = Number(pass.getAttribute('y')) + Number(pass.getAttribute('height'));
  expect(Number(fail.getAttribute('y'))).toBeCloseTo(zero, 0);
  expect(screen.getByRole('img', { name: 'runs' })).toHaveTextContent('runs');
});
