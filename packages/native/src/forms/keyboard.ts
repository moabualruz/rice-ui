import { keyboardInsetFor, revealOffset, subscribeKeyboardInset, subscribeSoftKeyboardHidden } from '@moabualruz/rice-ui-core/fields';
import { type RefObject, useEffect, useRef, useState } from 'react';
import { Dimensions, Keyboard, type NativeScrollEvent, type NativeSyntheticEvent, PixelRatio, Platform, type ScrollView, TextInput } from 'react-native';

// Keyboard avoidance for a scroll area of fields (ported from the AirFVR kit; the model is in
// @moabualruz/rice-ui-core/fields). Android pads the scroll area by the keyboard height and lifts the focused field
// above the keyboard; iOS insets natively and only ends editing when "Hide keyboard" leaves a bar behind.

/**
 * useBlurOnSoftKeyboardHidden ends editing on iOS when the software keyboard collapses to its shortcuts bar, so the
 * blur commits the field and the next touch is not swallowed by the scroll area re-insetting mid-press.
 */
export function useBlurOnSoftKeyboardHidden(): void {
  useEffect(
    () =>
      subscribeSoftKeyboardHidden(
        Keyboard,
        Platform.OS,
        () => Dimensions.get('screen').height,
        () => {
          const input = TextInput.State.currentlyFocusedInput();
          if (input) TextInput.State.blurTextInput(input);
        },
      ),
    [],
  );
}

export type KeyboardInsetScroll = {
  ref: RefObject<ScrollView | null>;
  scrollEventThrottle: number;
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  contentContainerStyle: { paddingBottom: number } | undefined;
};

/** Space kept below a revealed field for its error message, scaled with the system text size. */
const MESSAGE_MARGIN = 72;
/** Time for the inset padding to lay out before the focused field is measured. */
const SETTLE_MS = 120;

/** useKeyboardInsetScroll returns the props to spread on a ScrollView that holds fields. */
export function useKeyboardInsetScroll(): KeyboardInsetScroll {
  useBlurOnSoftKeyboardHidden();
  const ref = useRef<ScrollView>(null);
  const offset = useRef(0);
  const [inset, setInset] = useState(0);
  useEffect(() => {
    let pending: ReturnType<typeof setTimeout> | undefined;
    const stop = subscribeKeyboardInset(Keyboard, Platform.OS, (frame) => {
      clearTimeout(pending);
      setInset(keyboardInsetFor(Platform.OS, frame));
      if (!frame) return;
      const keyboardTop = frame.screenY > 0 ? frame.screenY : Dimensions.get('window').height - frame.height;
      pending = setTimeout(() => {
        const input = TextInput.State.currentlyFocusedInput();
        const host = ref.current?.getNativeScrollRef();
        if (!input || !host) return;
        host.measureInWindow((_x, viewportTop) =>
          input.measureInWindow((_fx, fieldTop, _w, height) => {
            const margin = Math.round(MESSAGE_MARGIN * PixelRatio.getFontScale());
            const next = revealOffset({ fieldTop, fieldBottom: fieldTop + height, viewportTop, keyboardTop, scrollOffset: offset.current, margin });
            if (next !== null) ref.current?.scrollTo({ y: next, animated: true });
          }),
        );
      }, SETTLE_MS);
    });
    return () => {
      clearTimeout(pending);
      stop();
    };
  }, []);
  return {
    ref,
    scrollEventThrottle: 16,
    onScroll: (event) => {
      offset.current = event.nativeEvent.contentOffset.y;
    },
    contentContainerStyle: inset > 0 ? { paddingBottom: inset } : undefined,
  };
}
