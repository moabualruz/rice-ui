import type { IconButtonProps } from '@moabualruz/rice-ui-core/contracts';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { expect, expectTypeOf, test, vi } from 'vitest';

import { I18nProvider } from '../i18n/I18nProvider';
import { a11yViolations } from '../test/axe';
import { IconButton } from './IconButton';

test('IconButton takes exactly the shared contract props', () => {
  expectTypeOf<ComponentProps<typeof IconButton>>().toEqualTypeOf<IconButtonProps>();
});

test('named by its label, onPress wins over the deprecated onClick, and a disabled button does not fire', async () => {
  const press = vi.fn();
  const click = vi.fn();
  const { container, rerender } = render(<IconButton icon="i-x" label="Close packet" onPress={press} onClick={click} />);
  const button = screen.getByRole('button', { name: 'Close packet' });
  expect(button).toHaveAttribute('title', 'Close packet');
  expect(button).toHaveAttribute('type', 'button');
  fireEvent.click(button);
  expect(press).toHaveBeenCalledTimes(1);
  expect(click).not.toHaveBeenCalled();
  rerender(<IconButton icon="i-x" label="Close packet" onClick={click} />);
  fireEvent.click(button);
  expect(click).toHaveBeenCalledTimes(1);
  rerender(<IconButton icon="i-x" label="Close packet" onPress={press} disabled />);
  expect(button).toBeDisabled();
  rerender(<IconButton icon="i-x" label="Close packet" onPress={press} isDisabled />);
  fireEvent.click(button);
  expect(press).toHaveBeenCalledTimes(1);
  expect(await a11yViolations(container)).toEqual([]);
});

test('a toggle reports pressed and a disclosure reports expanded', () => {
  render(
    <>
      <IconButton icon="eye" label="Show hidden" isPressed />
      <IconButton icon="more" label="More actions" isExpanded={false} />
    </>,
  );
  expect(screen.getByRole('button', { name: 'Show hidden' })).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('button', { name: 'More actions' })).toHaveAttribute('aria-expanded', 'false');
});

test('inside an Arabic provider a logical icon mirrors', () => {
  render(
    <I18nProvider locale="ar">
      <IconButton icon="back" label="رجوع" testID="back" />
    </I18nProvider>,
  );
  expect(screen.getByTestId('back').querySelector('svg')).toHaveAttribute('data-mirrored', 'true');
});

test('the ARIA attributes of the former HTML button still work, as on Button', () => {
  const { rerender } = render(<IconButton icon="menu" label="Open navigation" aria-expanded={false} aria-controls="rail" />);
  const button = screen.getByRole('button', { name: 'Open navigation' });
  expect(button).toHaveAttribute('aria-expanded', 'false');
  expect(button).toHaveAttribute('aria-controls', 'rail');
  rerender(<IconButton icon="menu" label="Open navigation" aria-pressed />);
  expect(button).toHaveAttribute('aria-pressed', 'true');
  rerender(<IconButton icon="menu" label="Open navigation" aria-pressed isPressed={false} />);
  expect(button).toHaveAttribute('aria-pressed', 'false');
});
