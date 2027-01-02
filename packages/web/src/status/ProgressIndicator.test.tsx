import { act, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { expect, expectTypeOf, test } from 'vitest';

import type { ProgressIndicatorProps } from '..';
import { I18nProvider } from '../i18n/I18nProvider';
import { a11yViolations } from '../test/axe';
import { ProgressIndicator } from './ProgressIndicator';

test('the renderer takes exactly the shared contract props', () => {
  expectTypeOf<ComponentProps<typeof ProgressIndicator>>().toEqualTypeOf<ProgressIndicatorProps>();
});

test('known work is a progressbar with its percentage and visible value text', async () => {
  const { container } = render(<ProgressIndicator label="Uploading the report" value={0.4} valueText="4 of 10 files" />);
  const bar = screen.getByRole('progressbar', { name: 'Uploading the report' });
  expect(bar).toHaveAttribute('aria-valuenow', '40');
  expect(bar).toHaveAttribute('aria-valuetext', '4 of 10 files');
  expect(screen.getByText('4 of 10 files')).toBeInTheDocument();
  expect(screen.queryByRole('status')).toBeNull();
  expect(await a11yViolations(container)).toEqual([]);
});

test('unknown-length work has no value and announces its name after mount through an empty status region', async () => {
  const { container } = render(<ProgressIndicator label="Checking the route" size="lg" />);
  const bar = screen.getByRole('progressbar', { name: 'Checking the route' });
  expect(bar).not.toHaveAttribute('aria-valuenow');
  await act(async () => {});
  expect(screen.getByRole('status')).toHaveTextContent('Checking the route');
  expect(container.querySelector('svg')?.getAttribute('width')).toBe('64');
  expect(await a11yViolations(container)).toEqual([]);
});

test('an empty name or an invented fraction is a caller bug', () => {
  expect(() => render(<ProgressIndicator label="" />)).toThrow(/label/);
  expect(() => render(<ProgressIndicator label="x" value={2} />)).toThrow(/fraction/);
});

test('inside an Arabic provider the indicator keeps the product name and sits in a right to left subtree', () => {
  render(
    <I18nProvider locale="ar">
      <ProgressIndicator label="جارٍ رفع التقرير" value={0.5} />
    </I18nProvider>,
  );
  const bar = screen.getByRole('progressbar', { name: 'جارٍ رفع التقرير' });
  expect(bar.closest('[dir]')).toHaveAttribute('dir', 'rtl');
});

test('a positive finite numeric size sets the drawn ring diameter directly', async () => {
  const { container } = render(<ProgressIndicator label="Syncing files" value={0.25} size={48} />);
  const svg = container.querySelector('svg');
  expect(svg?.getAttribute('width')).toBe('48');
  expect(svg?.getAttribute('height')).toBe('48');
  expect(await a11yViolations(container)).toEqual([]);
});

test('a non-positive or non-finite numeric size is a caller bug', () => {
  expect(() => render(<ProgressIndicator label="x" size={0} />)).toThrow(/size/);
  expect(() => render(<ProgressIndicator label="x" size={-4} />)).toThrow(/size/);
  expect(() => render(<ProgressIndicator label="x" size={Number.NaN} />)).toThrow(/size/);
  expect(() => render(<ProgressIndicator label="x" size={Number.POSITIVE_INFINITY} />)).toThrow(/size/);
});
