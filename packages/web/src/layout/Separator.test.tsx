import { render, screen } from '@testing-library/react';
import { expect, test } from 'vitest';

import { a11yViolations } from '../test/axe';
import { Separator } from './Separator';

test('a separator has the separator role and its orientation; a decorative one is hidden', () => {
  const { container } = render(
    <>
      <Separator />
      <Separator orientation="vertical" />
      <Separator decorative />
    </>,
  );
  const [horizontal, vertical] = screen.getAllByRole('separator');
  expect(horizontal).not.toHaveAttribute('aria-orientation', 'vertical');
  expect(vertical).toHaveAttribute('aria-orientation', 'vertical');
  expect(screen.getAllByRole('separator')).toHaveLength(2);
  expect(container.querySelector('[aria-hidden="true"]')).not.toBeNull();
});

test('axe finds no violations', async () => {
  render(
    <div>
      <p>A</p>
      <Separator />
      <p>B</p>
    </div>,
  );
  expect(await a11yViolations()).toEqual([]);
});
