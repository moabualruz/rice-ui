import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, test, vi } from 'vitest';

import { a11yViolations } from '../test/axe';
import { Slider } from './Slider';

test('the thumb is a slider named by the label with its value as text; arrows, Home, End and Page keys move it', async () => {
  const user = userEvent.setup();
  const change = vi.fn();
  render(<Slider label="Retention (days)" defaultValue={90} minValue={1} maxValue={365} step={1} onChange={change} />);
  const thumb = screen.getByRole('slider', { name: 'Retention (days)' });
  expect(thumb).toHaveValue('90');
  expect(thumb).toHaveAttribute('min', '1');
  expect(thumb).toHaveAttribute('max', '365');
  expect(screen.getByRole('status')).toHaveTextContent('90');
  await user.tab();
  expect(thumb).toHaveFocus();
  await user.keyboard('{ArrowRight}');
  expect(change).toHaveBeenLastCalledWith(91);
  await user.keyboard('{Home}');
  expect(thumb).toHaveValue('1');
  await user.keyboard('{End}');
  expect(thumb).toHaveValue('365');
  await user.keyboard('{PageDown}');
  expect(Number((thumb as HTMLInputElement).value)).toBeLessThan(365);
});

test('a disabled slider cannot be moved', async () => {
  const user = userEvent.setup();
  render(<Slider label="Retention" defaultValue={10} isDisabled description="Days." />);
  const thumb = screen.getByRole('slider', { name: 'Retention' });
  expect(thumb).toBeDisabled();
  await user.keyboard('{ArrowRight}');
  expect(thumb).toHaveValue('10');
});

test('axe finds no violations', async () => {
  render(
    <>
      <Slider label="A" defaultValue={10} />
      <Slider label="B" defaultValue={10} isDisabled />
    </>,
  );
  expect(await a11yViolations()).toEqual([]);
});
