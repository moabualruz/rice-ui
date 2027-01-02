import type { KeyboardHintProps } from '@moabualruz/rice-ui-core/contracts';
import { nativeTheme } from '@moabualruz/rice-ui-tokens/native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { ComponentProps } from 'react';
import { Keyboard, StyleSheet } from 'react-native';

import { Button } from './Button';
import { I18nProvider } from './I18nProvider';
import { KeyboardHint } from './KeyboardHint';
import { ThemeProvider } from './theme';

type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const sameProps = true satisfies Equal<ComponentProps<typeof KeyboardHint>, KeyboardHintProps>;

const spoken = { apple: 'Command K', other: 'Control K' };
const base: KeyboardHintProps = { shortcut: 'Mod+K', platform: 'other', spoken };
const hidden = { includeHiddenElements: true } as const;
const styleOf = (testID: string) => StyleSheet.flatten(screen.getByTestId(testID, hidden).props.style);

afterEach(() => jest.restoreAllMocks());

test('KeyboardHint takes exactly the shared contract props', () => {
  expect(sameProps).toBe(true);
});

test('the hint follows changing evidence: hidden until a physical keyboard is known, hidden again on touch', async () => {
  const { rerender } = await render(<KeyboardHint {...base} />);
  expect(screen.queryByTestId('keyboard-hint', hidden)).toBeNull();
  await rerender(<KeyboardHint {...base} evidence="physical" />);
  expect(screen.getByText('Ctrl+K', hidden)).toBeTruthy();
  await rerender(<KeyboardHint {...base} evidence="touch" />);
  expect(screen.queryByTestId('keyboard-hint', hidden)).toBeNull();
  await rerender(<KeyboardHint {...base} evidence="physical" />);
  expect(screen.getByTestId('keyboard-hint')).toBeTruthy();
  await rerender(<KeyboardHint {...base} evidence="unknown" />);
  expect(screen.queryByTestId('keyboard-hint', hidden)).toBeNull();
});

test('the glyphs are hidden from screen readers and one element carries the combination of the shown platform', async () => {
  const { rerender } = await render(<KeyboardHint {...base} evidence="physical" />);
  expect(screen.getAllByLabelText('Control K')).toHaveLength(1);
  expect(screen.queryByText('Ctrl+K')).toBeNull();
  expect(screen.getByTestId('keyboard-hint').props).toMatchObject({ accessible: true, accessibilityRole: 'text' });
  await rerender(<KeyboardHint {...base} platform="apple" evidence="physical" />);
  expect(screen.getByLabelText('Command K')).toBeTruthy();
  expect(screen.getByText('⌘K', hidden)).toBeTruthy();
  expect(screen.queryByLabelText('Control K')).toBeNull();
});

test('inside an Arabic provider the hint is laid out right to left and the key caps keep their order', async () => {
  await render(
    <I18nProvider locale="ar">
      <KeyboardHint shortcut="G F" platform="other" spoken={{ apple: 'G ثم F', other: 'G ثم F' }} evidence="physical" />
    </I18nProvider>,
  );
  expect(styleOf('keyboard-hint').direction).toBe('rtl');
  expect(styleOf('keyboard-hint-caps')).toMatchObject({ direction: 'ltr', flexDirection: 'row' });
  expect(screen.getByLabelText('G ثم F')).toBeTruthy();
  expect(screen.getAllByText(/^[GF]$/, hidden).map((cap) => cap.children)).toEqual([['G'], ['F']]);
});

test.each(['dark', 'light'] as const)('the key cap takes its colors from the %s theme', async (mode) => {
  await render(
    <ThemeProvider theme="terminal" mode={mode}>
      <KeyboardHint {...base} evidence="physical" />
    </ThemeProvider>,
  );
  const t = nativeTheme('terminal', mode);
  expect(StyleSheet.flatten(screen.getByText('Ctrl+K', hidden).props.style)).toMatchObject({ color: t.fg2, backgroundColor: t.surface2, borderColor: t.border });
});

test.each(['unknown', 'touch', 'physical'] as const)('with %s evidence the action keeps its name and press, and no keyboard listener is added', async (evidence) => {
  const listen = jest.spyOn(Keyboard, 'addListener');
  const press = jest.fn();
  await render(
    <>
      <Button onPress={press}>Open search</Button>
      <KeyboardHint {...base} evidence={evidence} />
    </>,
  );
  const action = screen.getByRole('button', { name: 'Open search' });
  expect(action).toBeEnabled();
  await fireEvent.press(action);
  expect(press).toHaveBeenCalledTimes(1);
  expect(screen.getAllByRole('button')).toHaveLength(1);
  expect(listen).not.toHaveBeenCalled();
});
