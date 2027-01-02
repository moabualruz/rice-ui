import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import { AccessibilityInfo, Platform, Pressable, StyleSheet, Text, type View } from 'react-native';

import { Button } from './Button';
import { ThemeProvider } from './theme';

afterEach(() => jest.restoreAllMocks());

test.each([
  ['primary', false, false, '#105a7c'],
  ['primary', true, false, '#0d7197'],
  ['primary', false, true, '#0d7197'],
  ['default', false, false, '#dde2e3'],
  ['ghost', false, false, '#dde2e3'],
  ['danger', false, false, '#dde2e3'],
] as const)('pressed %s with disabled=%s pending=%s', async (variant, disabled, pending, expected) => {
  const light = { accent: '#0d7197', accentPressed: '#105a7c', border: '#dde2e3' };
  await render(
    <ThemeProvider mode="light" brand={{ name: 'test', scales: {}, densities: {}, themes: { observatory: { light } } }}>
      <Button variant={variant} disabled={disabled} isPending={pending}>
        Apply
      </Button>
    </ThemeProvider>,
  );
  const style = screen.UNSAFE_getByType(Pressable).props.style;
  expect(StyleSheet.flatten(style({ pressed: true })).backgroundColor).toBe(expected);
});

test('a button has the button role and its name, and presses', async () => {
  const press = jest.fn();
  await render(<Button onPress={press}>Save</Button>);
  const button = screen.getByRole('button', { name: 'Save' });
  await fireEvent.press(button);
  expect(press).toHaveBeenCalledTimes(1);
});

test('a disabled button reports the disabled accessibility state and does not press', async () => {
  const press = jest.fn();
  await render(
    <Button disabled onPress={press}>
      Save
    </Button>,
  );
  const button = screen.getByRole('button', { name: 'Save' });
  expect(button).toBeDisabled();
  await fireEvent.press(button);
  expect(press).not.toHaveBeenCalled();
});

test('an explicit accessibility label names the button; variants and focus render in any theme', async () => {
  const focus = jest.fn();
  const blur = jest.fn();
  await render(
    <ThemeProvider theme="terminal" mode="light">
      <Button variant="primary" accessibilityLabel="Save the draft" onFocus={focus} onBlur={blur}>
        Save
      </Button>
      <Button variant="ghost">Ghost</Button>
      <Button variant="danger">Danger</Button>
    </ThemeProvider>,
  );
  const primary = screen.getByRole('button', { name: 'Save the draft' });
  await fireEvent(primary, 'focus');
  await fireEvent(primary, 'blur');
  expect(focus).toHaveBeenCalledTimes(1);
  expect(blur).toHaveBeenCalledTimes(1);
  expect(screen.getAllByRole('button')).toHaveLength(3);
});

test('the ref reaches the Pressable, so an overlay can return screen reader focus to it', async () => {
  const ref = createRef<View>();
  await render(<Button ref={ref}>Open</Button>);
  expect(ref.current).not.toBeNull();
});

test('the shared contract props: onClick and isDisabled alias, pending and busy block presses, long press, hint and state', async () => {
  const click = jest.fn();
  const long = jest.fn();
  const press = jest.fn();
  const { rerender } = await render(
    <Button onClick={click} onLongPress={long} accessibilityHint="Runs it again" aria-pressed aria-expanded={false} testID="retry" id="retry" small>
      Retry
    </Button>,
  );
  const button = screen.getByTestId('retry');
  expect(button.props.accessibilityHint).toBe('Runs it again');
  expect(button.props.accessibilityState).toMatchObject({ selected: true, expanded: false, busy: false, disabled: false });
  await fireEvent.press(button);
  await fireEvent(button, 'longPress');
  expect(click).toHaveBeenCalledTimes(1);
  expect(long).toHaveBeenCalledTimes(1);

  await rerender(
    <Button isPending onClick={press} onLongPress={long} testID="retry" aria-label="Retrying">
      Retry
    </Button>,
  );
  const pending = screen.getByRole('button', { name: 'Retrying' });
  expect(pending.props.accessibilityState).toMatchObject({ busy: true, disabled: false });
  // The handler is onClick here: the test renderer would otherwise find onPress on the Button element itself.
  await fireEvent.press(pending);
  expect(press).not.toHaveBeenCalled();

  await rerender(
    <Button isDisabled onPress={press} accessibilityState={{ busy: true }}>
      Retry
    </Button>,
  );
  expect(screen.getByRole('button', { name: 'Retry' })).toBeDisabled();
  await rerender(<Button>No handler</Button>);
  await fireEvent.press(screen.getByRole('button', { name: 'No handler' }));
});

test('a leading icon renders as a decorative sibling and leaves the announced name unchanged', async () => {
  const press = jest.fn();
  await render(
    <Button leadingIcon={<Text testID="leading-icon">+</Text>} onPress={press}>
      Add
    </Button>,
  );
  const button = screen.getByRole('button', { name: 'Add' });
  expect(screen.queryByTestId('leading-icon')).toBeNull();
  expect(screen.getByTestId('leading-icon', { includeHiddenElements: true })).toHaveTextContent('+');
  expect(screen.queryByRole('button', { name: '+ Add' })).toBeNull();
  await fireEvent.press(button);
  expect(press).toHaveBeenCalledTimes(1);
});

test('a conditional icon that evaluates to false leaves no gap', async () => {
  await render(<Button leadingIcon={false}>Save</Button>);
  const style = screen.UNSAFE_getByType(Pressable).props.style;
  expect(StyleSheet.flatten(style({ pressed: false })).gap).toBeUndefined();
});

test('the minimum touch target is the theme targetMin, including a raised target of 56', async () => {
  const brand = { name: 'test', scales: {}, themes: {}, densities: { compact: { targetMin: '3.5rem' } } };
  const view = await render(
    <ThemeProvider>
      <Button>Tap</Button>
    </ThemeProvider>,
  );
  const size = () => {
    const style = screen.UNSAFE_getByType(Pressable).props.style;
    const flat = StyleSheet.flatten(style({ pressed: false }));
    return { minHeight: flat.minHeight, minWidth: flat.minWidth };
  };
  const floor = Platform.OS === 'ios' ? 44 : 48;
  expect(size()).toEqual({ minHeight: floor, minWidth: floor });
  await view.rerender(
    <ThemeProvider density="compact" brand={brand}>
      <Button>Tap</Button>
    </ThemeProvider>,
  );
  expect(size()).toEqual({ minHeight: 56, minWidth: 56 });
});

test.each([true, false])(
  'the OS reduceMotion=%s setting suppresses only the pressed transform, keeping the enabled pressed color',
  async (reduceMotion) => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduceMotion);
    const light = { accent: '#0d7197', accentPressed: '#105a7c', border: '#dde2e3' };
    await render(
      <ThemeProvider mode="light" brand={{ name: 'test', scales: {}, densities: {}, themes: { observatory: { light } } }}>
        <Button variant="primary">Apply</Button>
      </ThemeProvider>,
    );
    await act(async () => {});
    const style = screen.UNSAFE_getByType(Pressable).props.style;
    const pressed = StyleSheet.flatten(style({ pressed: true }));
    expect(pressed.backgroundColor).toBe('#105a7c');
    if (reduceMotion) expect(pressed.transform).toBeUndefined();
    else expect(pressed.transform).toEqual([{ scale: 0.97 }]);
  },
);
