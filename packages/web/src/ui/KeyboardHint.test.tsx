import type { KeyboardHintProps } from '@moabualruz/rice-ui-core/contracts';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, expect, expectTypeOf, test, vi } from 'vitest';

import { I18nProvider } from '../i18n/I18nProvider';
import { a11yViolations } from '../test/axe';
import { Button } from './Button';
import { KeyboardHint } from './KeyboardHint';

const spoken = { apple: 'Command K', other: 'Control K' };
const base: KeyboardHintProps = { shortcut: 'Mod+K', platform: 'other', spoken };

// The text assistive technology can reach: everything outside aria-hidden.
const exposedText = (element: Element) => {
  const copy = element.cloneNode(true) as Element;
  for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
  return copy.textContent;
};

afterEach(() => vi.restoreAllMocks());

test('KeyboardHint takes exactly the shared contract props', () => {
  expectTypeOf<ComponentProps<typeof KeyboardHint>>().toEqualTypeOf<KeyboardHintProps>();
});

test('the hint follows changing evidence: hidden until a physical keyboard is known, hidden again on touch', () => {
  const { container, rerender } = render(<KeyboardHint {...base} />);
  expect(container).toBeEmptyDOMElement();
  rerender(<KeyboardHint {...base} evidence="physical" />);
  expect(container.querySelector('kbd')).toHaveTextContent('Ctrl+K');
  rerender(<KeyboardHint {...base} evidence="touch" />);
  expect(container).toBeEmptyDOMElement();
  rerender(<KeyboardHint {...base} evidence="physical" />);
  expect(container.querySelector('kbd')).toBeInTheDocument();
  rerender(<KeyboardHint {...base} evidence="unknown" />);
  expect(container).toBeEmptyDOMElement();
});

test('the glyphs are hidden from assistive technology and the combination is exposed once, for the shown platform', () => {
  const { rerender } = render(<KeyboardHint {...base} evidence="physical" />);
  expect(screen.getByTestId('keyboard-hint-caps')).toHaveAttribute('aria-hidden', 'true');
  expect(exposedText(screen.getByTestId('keyboard-hint'))).toBe('Control K');
  rerender(<KeyboardHint {...base} platform="apple" evidence="physical" />);
  expect(screen.getByTestId('keyboard-hint-caps')).toHaveTextContent('⌘K');
  expect(exposedText(screen.getByTestId('keyboard-hint'))).toBe('Command K');
});

test('inside an Arabic provider the key caps keep their order and the spoken text reads right to left', () => {
  const words = { apple: 'G ثم F', other: 'G ثم F' };
  render(
    <I18nProvider locale="ar">
      <KeyboardHint shortcut="G F" platform="other" spoken={words} evidence="physical" />
    </I18nProvider>,
  );
  const caps = screen.getByTestId('keyboard-hint-caps');
  expect(caps).toHaveAttribute('dir', 'ltr');
  expect([...caps.querySelectorAll('kbd')].map((cap) => cap.textContent)).toEqual(['G', 'F']);
  expect(screen.getByText('G ثم F').closest('[dir]')).toHaveAttribute('dir', 'rtl');
});

test.each(['unknown', 'touch', 'physical'] as const)('with %s evidence the action beside the hint keeps its name and its press', (evidence) => {
  const press = vi.fn();
  render(
    <>
      <Button onPress={press}>Open search</Button>
      <KeyboardHint {...base} evidence={evidence} />
    </>,
  );
  const action = screen.getByRole('button', { name: 'Open search' });
  expect(action).toBeEnabled();
  fireEvent.click(action);
  expect(press).toHaveBeenCalledTimes(1);
});

test('the hint is not interactive, adds no key listener and passes axe', async () => {
  const spies = [vi.spyOn(window, 'addEventListener'), vi.spyOn(document, 'addEventListener')];
  const { container } = render(<KeyboardHint {...base} evidence="physical" />);
  const types = spies.flatMap((spy) => spy.mock.calls.map((call) => String(call[0])));
  expect(types.filter((type) => type.startsWith('key'))).toEqual([]);
  expect(container.querySelector('button, a, [tabindex], [role]')).toBeNull();
  expect(await a11yViolations(container)).toEqual([]);
});
