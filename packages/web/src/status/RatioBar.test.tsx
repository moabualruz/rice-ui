import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { a11yViolations } from '../test/axe';
import { RatioBar } from './RatioBar';

const widths = (container: HTMLElement) => Array.from(container.querySelectorAll<HTMLElement>('[data-plot-data]')).map((e) => e.style.width);

test('the bar is one image named with the same text as the caption', () => {
  const { container } = render(<RatioBar label="Checks passed" ratio={{ numerator: 7, denominator: 10 }} />);
  expect(screen.getByRole('img', { name: 'Checks passed: 7 of 10 (70%)' })).toBeInTheDocument();
  expect(container.querySelector('[aria-hidden="true"]')).toHaveTextContent('7 of 10 (70%)');
  expect(widths(container)).toEqual(['70%']);
});

test('unknown items draw a separate hatched part and are named', () => {
  const { container } = render(<RatioBar label="Checks" ratio={{ numerator: 5, denominator: 10, unknown: 3 }} />);
  expect(screen.getByRole('img', { name: 'Checks: 5 of 10 (50%), 3 unknown' })).toBeInTheDocument();
  expect(widths(container)).toEqual(['50%', '30%']);
});

test('an observed zero draws no fill but says 0 of 10', () => {
  const { container } = render(<RatioBar label="Checks" ratio={{ numerator: 0, denominator: 10 }} />);
  expect(screen.getByRole('img', { name: 'Checks: 0 of 10 (0%)' })).toBeInTheDocument();
  expect(widths(container)).toEqual([]);
});

test.each([
  ['unavailable', { numerator: 0, denominator: 10, state: 'unavailable' as const }, 'Unavailable', ['100%']],
  ['denied', { numerator: 3, denominator: 10, state: 'denied' as const }, 'Not permitted', ['100%']],
  ['no items', { numerator: 0, denominator: 0 }, 'No items', []],
  ['all unknown', { numerator: 0, denominator: 4, unknown: 4 }, 'Unknown', ['100%']],
  ['invalid', { numerator: 9, denominator: 4 }, 'Unknown', []],
])('%s is the word, never 0 percent', (_name, ratio, word, hatch) => {
  const { container } = render(<RatioBar label="Checks" ratio={ratio} />);
  expect(screen.getByRole('img', { name: `Checks: ${word}` })).toBeInTheDocument();
  expect(widths(container)).toEqual(hatch);
});

test('a tone colors the known part; an unknown tone falls back to accent', () => {
  const a = render(<RatioBar label="A" ratio={{ numerator: 1, denominator: 2 }} tone="danger" />);
  const b = render(<RatioBar label="B" ratio={{ numerator: 1, denominator: 2 }} tone="partial" />);
  expect(a.container.querySelector('[data-plot-data]')?.className).not.toBe(b.container.querySelector('[data-plot-data]')?.className);
});

test('axe finds no violations', async () => {
  render(
    <>
      <RatioBar label="A" ratio={{ numerator: 1, denominator: 2 }} />
      <RatioBar label="B" ratio={{ numerator: 0, denominator: 2, state: 'unavailable' }} />
    </>,
  );
  expect(await a11yViolations()).toEqual([]);
});
