import { keyboardInsetFor, revealOffset, subscribeKeyboardInset, subscribeSoftKeyboardHidden } from '@moabualruz/rice-ui-core/fields';
import { backOwners } from '@moabualruz/rice-ui-core/navigation';
import { type RefObject, useEffect, useRef, useState } from 'react';
import {
  BackHandler,
  Dimensions,
  Keyboard,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  PixelRatio,
  Platform,
  type ScrollView,
  TextInput,
  useWindowDimensions,
} from 'react-native';

// Native platform hooks (docs/navigation.md). The web has no counterpart: the browser scales text through zoom, owns
// keyboard avoidance and has no hardware Back.

/** useTextScale returns the system text size factor (1 at the default size); layouts that fit at 1 can move into flow above it. */
export function useTextScale(): number {
  return useWindowDimensions().fontScale;
}

/**
 * useHardwareBack hands the Android back button to the kit Back owners (@moabualruz/rice-ui-core/navigation): an open
 * keyboard closes first, then the foreground owner (an overlay, a menu, a protected draft) takes it, and with no owner
 * the event falls through to the navigator. Mount it once near the app root.
 */
export function useHardwareBack(): void {
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (Keyboard.isVisible()) {
        Keyboard.dismiss();
        return true;
      }
      return backOwners.dispatch();
    });
    return () => subscription.remove();
  }, []);
}

/** iOS: ends editing when the software keyboard collapses to a bar, so the next press is not swallowed by a re-inset. */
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

/** The ScrollView props useKeyboardInsetScroll returns. */
export type KeyboardInsetScroll = {
  ref: RefObject<ScrollView | null>;
  scrollEventThrottle: number;
  onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
  contentContainerStyle: { paddingBottom: number } | undefined;
};

/**
 * useKeyboardInsetScroll returns ScrollView props that keep a focused field above the Android keyboard: bottom padding
 * the height of the keyboard and a scroll that reveals the field and room for its message. On iOS it only adds
 * useBlurOnSoftKeyboardHidden; iOS insets natively.
 */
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
      // Wait for the inset padding to lay out before scrolling the focused field into view.
      pending = setTimeout(() => {
        const input = TextInput.State.currentlyFocusedInput();
        const host = ref.current?.getNativeScrollRef();
        if (!input || !host) return;
        host.measureInWindow((_vx, viewportTop) =>
          input.measureInWindow((_x, fieldTop, _w, height) => {
            const next = revealOffset({
              fieldTop,
              fieldBottom: fieldTop + height,
              viewportTop,
              keyboardTop,
              scrollOffset: offset.current,
              margin: Math.round(72 * PixelRatio.getFontScale()),
            });
            if (next !== null) ref.current?.scrollTo({ y: next, animated: true });
          }),
        );
      }, 120);
    });
    return () => {
      clearTimeout(pending);
      stop();
    };
  }, []);
  return {
    ref,
    scrollEventThrottle: 16,
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = event.nativeEvent.contentOffset.y;
    },
    contentContainerStyle: inset > 0 ? { paddingBottom: inset } : undefined,
  };
}
