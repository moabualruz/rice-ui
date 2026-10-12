import { fireEvent, render, screen } from '@testing-library/react-native';
import { createRef } from 'react';
import type { View } from 'react-native';

import { Button } from './Button';
import { ThemeProvider } from './theme';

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
