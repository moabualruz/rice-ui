import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { DEFAULT_LEVEL_WORDS, DEFAULT_THRESHOLDS, Gauge, level, Meter, Spark } from './charts';

test('levels turn amber at 70 and red at 85', () => {
  expect([level(69), level(70), level(84), level(85)]).toEqual(['ok', 'warn', 'warn', 'bad']);
  expect(DEFAULT_LEVEL_WORDS.bad).toBe('At limit');
  expect(DEFAULT_THRESHOLDS).toEqual({ warn: 70, bad: 85 });
});

test('a product sets its own thresholds and level words', () => {
  const th = { warn: 50, bad: 60 };
  expect([level(49, th), level(50, th), level(60, th)]).toEqual(['ok', 'warn', 'bad']);
  const { container } = render(
    <>
      <Gauge value={55} label="Queue" thresholds={th} words={{ ok: 'Fine', warn: 'Slow', bad: 'Stuck' }} />
      <Meter value={55} label="queue" thresholds={th} />
    </>,
  );
  expect(screen.getByRole('img', { name: 'Queue 55 percent, Slow' })).toBeInTheDocument();
  const [first, second] = [...container.querySelectorAll('line')];
  expect(first).not.toBeUndefined();
  expect(second).not.toBeUndefined();
});

test('a gauge with no value says it is not reported', () => {
  render(<Gauge value={null} label="Disk" />);
  expect(screen.getByRole('img', { name: 'Disk not reported' })).toHaveTextContent('-Disk');
});

test('a gauge names its value and level, clamped to 0 to 100, and draws no arc at zero', () => {
  const { container } = render(
    <>
      <Gauge value={62.4} label="CPU" />
      <Gauge value={140} label="Mem" />
      <Gauge value={0} label="Disk" size={108} />
    </>,
  );
  expect(screen.getByRole('img', { name: 'CPU 62 percent, Healthy' })).toHaveTextContent('62%CPU');
  expect(screen.getByRole('img', { name: 'Mem 100 percent, At limit' })).toBeInTheDocument();
  const zero = screen.getByRole('img', { name: 'Disk 0 percent, Healthy' });
  expect(zero.querySelectorAll('path')).toHaveLength(1);
  // two threshold ticks per gauge
  expect(container.querySelectorAll('line')).toHaveLength(6);
});

test('a meter fills to its value and is named for assistive tech', () => {
  render(
    <>
      <Meter value={71} label="mkh-pc Mem 71 percent, Watch" />
      <Meter value={-5} label="queue" flat />
    </>,
  );
  expect(screen.getByRole('img', { name: 'mkh-pc Mem 71 percent, Watch' }).firstElementChild).toHaveStyle({ width: '71%' });
  expect(screen.getByRole('img', { name: 'queue' }).firstElementChild).toHaveStyle({ width: '0%' });
});

test('a sparkline draws the series with a dot on the latest value, and nothing for one point', () => {
  const { container, rerender } = render(<Spark values={[1, 3, 2]} width={80} height={24} />);
  expect(container.querySelector('path')).toHaveAttribute('d', 'M0.0 22.0L40.0 2.0L80.0 12.0');
  expect(container.querySelector('circle')).toHaveAttribute('cx', '80');
  rerender(<Spark values={[5]} />);
  expect(container.querySelector('svg')).toBeNull();
  rerender(<Spark values={[2, 2]} />);
  expect(container.querySelector('path')).toHaveAttribute('d', 'M0.0 22.0L80.0 22.0');
});
