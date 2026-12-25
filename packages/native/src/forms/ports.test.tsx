import { createFocusRegistry, FocusRegistryProvider } from '@moabualruz/rice-ui-core/fields';
import { act, fireEvent, render, renderHook, screen } from '@testing-library/react-native';
import * as RN from 'react-native';
import { Keyboard, Platform, type ScrollView, TextInput } from 'react-native';
import { useKeyboardInsetScroll } from '../platform/hooks';
import { DateField } from './DateField';
import { DateTimeField } from './DateTimeField';
import { MoneyField } from './MoneyField';
import { TextField } from './TextField';

jest.mock('@react-native-community/datetimepicker', () => ({ __esModule: true, default: () => null }));

afterEach(() => {
  Platform.OS = 'ios';
  jest.restoreAllMocks();
  jest.useRealTimers();
});

test('a single-line field turns pasted line breaks into spaces; a multi-line field keeps them', async () => {
  const onChangeText = jest.fn();
  await render(
    <>
      <TextField label="Plate" onChange={onChangeText} />
      <TextField label="Notes" multiline onChange={onChangeText} />
    </>,
  );
  await fireEvent.changeText(screen.getByLabelText('Plate'), 'RJ\r\n612');
  expect(onChangeText).toHaveBeenLastCalledWith('RJ 612');
  await fireEvent.changeText(screen.getByLabelText('Notes'), 'a\nb');
  expect(onChangeText).toHaveBeenLastCalledWith('a\nb');
});

test('enlarged text wraps a single-line field, but only after editing ends', async () => {
  const window = (fontScale: number) => ({ window: { width: 390, height: 844, scale: 3, fontScale }, screen: { width: 390, height: 844, scale: 3, fontScale } });
  await act(() => RN.Dimensions.set(window(1)));
  const { rerender } = await render(<TextField label="Plate" defaultValue="RJ" />);
  const input = screen.getByLabelText('Plate');
  expect(input.props.multiline).toBe(false);
  await fireEvent(input, 'focus');
  await act(() => RN.Dimensions.set(window(2)));
  await rerender(<TextField label="Plate" defaultValue="RJ" />);
  expect(screen.getByLabelText('Plate').props.multiline).toBe(false);
  await fireEvent(screen.getByLabelText('Plate'), 'blur');
  const wrapped = screen.getByLabelText('Plate');
  expect(wrapped.props.multiline).toBe(true);
  expect(wrapped.props.submitBehavior).toBe('blurAndSubmit');
  expect(wrapped.props.value).toBe('RJ');
  await act(() => RN.Dimensions.set(window(1)));
});

test.each(['ios', 'android'] as const)('a masked field stays masked on one line at every text size (%s)', async (os) => {
  Platform.OS = os;
  for (const fontScale of [1, 1.3, 3]) {
    const size = { width: 390, height: 844, scale: 3, fontScale };
    await act(() => RN.Dimensions.set({ window: size, screen: size }));
    for (const multiline of [undefined, true])
      for (const inputMode of [undefined, 'text', 'numeric', 'decimal', 'email', 'tel', 'url', 'search'] as const) {
        const { unmount } = await render(<TextField label="Token" isMasked multiline={multiline} inputMode={inputMode} defaultValue="abc" />);
        const { props } = screen.getByLabelText('Token');
        expect(props).toMatchObject({ secureTextEntry: true, multiline: false, submitBehavior: 'blurAndSubmit' });
        expect(['default', 'number-pad', 'decimal-pad']).toContain(props.keyboardType);
        await unmount();
      }
  }
  const size = { width: 390, height: 844, scale: 3, fontScale: 1 };
  await act(() => RN.Dimensions.set({ window: size, screen: size }));
});

test('a masked field stays on one line when the text size changes while it is shown', async () => {
  const size = (fontScale: number) => ({ window: { width: 390, height: 844, scale: 3, fontScale }, screen: { width: 390, height: 844, scale: 3, fontScale } });
  await act(() => RN.Dimensions.set(size(1)));
  await render(<TextField label="Token" isMasked defaultValue="abc" />);
  await fireEvent(screen.getByLabelText('Token'), 'focus');
  await act(() => RN.Dimensions.set(size(2)));
  await fireEvent(screen.getByLabelText('Token'), 'blur');
  expect(screen.getByLabelText('Token').props).toMatchObject({ secureTextEntry: true, multiline: false, value: 'abc' });
  await act(() => RN.Dimensions.set(size(1)));
});

test('a multiline field inserts a newline on Return', async () => {
  await render(<TextField label="Notes" multiline />);
  expect(screen.getByLabelText('Notes').props.submitBehavior).toBe('newline');
});

test('a FocusRegistryProvider focuses native fields by their focusId', async () => {
  const focus = jest.spyOn(TextInput.prototype, 'focus').mockImplementation(() => undefined);
  const registry = createFocusRegistry();
  await render(
    <FocusRegistryProvider registry={registry}>
      <TextField label="Name" focusId="name" />
      <DateField label="Due" value="" onChange={() => {}} focusId="due" />
      <DateTimeField label="Pickup" value={{ localDate: '', localTime: '', zone: 'UTC' }} zones={[{ id: 'UTC', label: 'UTC' }]} onChange={() => {}} focusId="pickup" />
      <MoneyField label="Amount" value={{ text: '', currency: 'USD' }} currencies={['USD']} onChange={() => {}} focusId="amount" />
    </FocusRegistryProvider>,
  );
  for (const id of ['name', 'due', 'pickup', 'amount']) expect(registry.request(id)).toBe(true);
  expect(focus).toHaveBeenCalledTimes(4);
});

type Listener = (event: { endCoordinates: { height: number; screenY: number } }) => void;
function fakeKeyboard() {
  const listeners = new Map<string, Listener>();
  let open = 0;
  jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, listener: Listener) => {
    listeners.set(event, listener);
    open += 1;
    return {
      remove: () => {
        open -= 1;
      },
    };
  }) as unknown as typeof Keyboard.addListener);
  return Object.assign(listeners, { open: () => open });
}

test('on Android the scroll area pads for the keyboard and lifts the focused field above it', async () => {
  Platform.OS = 'android';
  jest.useFakeTimers();
  const listeners = fakeKeyboard();
  const scrollTo = jest.fn();
  const input = { measureInWindow: (cb: (x: number, y: number, w: number, h: number) => void) => cb(0, 1600, 300, 60) };
  jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue(input as never);
  const { result, unmount } = await renderHook(() => useKeyboardInsetScroll());
  result.current.ref.current = { getNativeScrollRef: () => ({ measureInWindow: (cb: (x: number, y: number) => void) => cb(0, 100) }), scrollTo } as unknown as ScrollView;
  await act(() => result.current.onScroll({ nativeEvent: { contentOffset: { y: 400 } } } as never));
  await act(() => listeners.get('keyboardDidShow')?.({ endCoordinates: { height: 789, screenY: 1517 } }));
  expect(result.current.contentContainerStyle).toEqual({ paddingBottom: 789 });
  await act(() => jest.runAllTimers());
  expect(scrollTo).toHaveBeenCalledWith({ y: expect.any(Number), animated: true });
  await act(() => listeners.get('keyboardDidHide')?.({ endCoordinates: { height: 0, screenY: 0 } }));
  expect(result.current.contentContainerStyle).toBeUndefined();
  await unmount();
  expect(listeners.open()).toBe(0);
});

test('on iOS a keyboard that collapses to its bar ends editing', async () => {
  const listeners = fakeKeyboard();
  const blur = jest.spyOn(TextInput.State, 'blurTextInput').mockImplementation(() => undefined);
  jest.spyOn(TextInput.State, 'currentlyFocusedInput').mockReturnValue({} as never);
  const { result } = await renderHook(() => useKeyboardInsetScroll());
  expect(result.current.contentContainerStyle).toBeUndefined();
  const screenHeight = RN.Dimensions.get('screen').height;
  await act(() => listeners.get('keyboardDidShow')?.({ endCoordinates: { height: 400, screenY: screenHeight - 400 } }));
  await act(() => listeners.get('keyboardDidChangeFrame')?.({ endCoordinates: { height: 66, screenY: screenHeight - 66 } }));
  expect(blur).toHaveBeenCalledTimes(1);
});
