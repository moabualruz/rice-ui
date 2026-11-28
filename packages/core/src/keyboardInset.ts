// Keyboard avoidance for native scroll areas (ported from the AirFVR kit). An edge-to-edge Android window keeps its full
// height when the keyboard opens, so adjustResize no longer shrinks a scroll view: the scroll area instead takes bottom
// padding equal to the keyboard height and lifts the focused field above the keyboard top. iOS insets natively
// (automaticallyAdjustKeyboardInsets), so every other platform reports no inset. Headless: the keyboard event source is
// passed in (React Native's Keyboard has this shape), so the model runs in any test runner.

export type KeyboardFrame = { readonly height: number; readonly screenY: number };

export type KeyboardEvents = {
  addListener(event: 'keyboardDidShow' | 'keyboardDidHide' | 'keyboardDidChangeFrame', listener: (event: { endCoordinates: KeyboardFrame }) => void): { remove(): void };
};

/** The tallest keyboard frame that is only a shortcuts or accessory bar, not a software keyboard. */
const KEYBOARD_BAR_MAX_HEIGHT = 120;

/**
 * iOS: onHidden runs when a full software keyboard collapses to a bar while its input keeps focus (iPad "Hide keyboard").
 * The next touch would collapse the bar and re-inset the scroll area mid-press, so the caller ends editing at the hide. A
 * bar that never followed a full keyboard (a hardware keyboard) keeps focus.
 */
export function subscribeSoftKeyboardHidden(keyboard: KeyboardEvents, platform: string, screenHeight: () => number, onHidden: () => void): () => void {
  if (platform !== 'ios') return () => {};
  let full = false;
  const update = ({ endCoordinates: { height, screenY } }: { endCoordinates: KeyboardFrame }) => {
    const covered = Math.max(0, Math.min(height, screenHeight() - screenY));
    if (covered > KEYBOARD_BAR_MAX_HEIGHT) full = true;
    else if (full) {
      full = false;
      if (covered > 0) onHidden();
    }
  };
  const subscriptions = (['keyboardDidShow', 'keyboardDidChangeFrame', 'keyboardDidHide'] as const).map((event) => keyboard.addListener(event, update));
  return () => {
    for (const subscription of subscriptions) subscription.remove();
  };
}

/** keyboardInsetFor is the bottom padding a scroll area needs while the keyboard covers it. */
export function keyboardInsetFor(platform: string, frame: KeyboardFrame | null): number {
  return platform === 'android' && frame ? Math.max(0, frame.height) : 0;
}

/** subscribeKeyboardInset reports the keyboard frame on Android, and null when it hides; elsewhere it does nothing. */
export function subscribeKeyboardInset(keyboard: KeyboardEvents, platform: string, onChange: (frame: KeyboardFrame | null) => void): () => void {
  if (platform !== 'android') return () => {};
  const shown = keyboard.addListener('keyboardDidShow', (event) => onChange(event.endCoordinates));
  const hidden = keyboard.addListener('keyboardDidHide', () => onChange(null));
  return () => {
    shown.remove();
    hidden.remove();
  };
}

export type RevealInput = {
  /** The focused field's top and bottom in window coordinates. */
  readonly fieldTop: number;
  readonly fieldBottom: number;
  /** The scroll area's top in window coordinates. */
  readonly viewportTop: number;
  readonly keyboardTop: number;
  readonly scrollOffset: number;
  /** Space kept below the field for its validation message. */
  readonly margin: number;
};

/** revealOffset is the scroll offset that lifts the field and its message above the keyboard, or null when visible. */
export function revealOffset({ fieldTop, fieldBottom, viewportTop, keyboardTop, scrollOffset, margin }: RevealInput): number | null {
  const overlap = fieldBottom + margin - keyboardTop;
  if (overlap <= 0) return null;
  // Never push the field's own top out of the scroll area.
  const delta = Math.min(overlap, Math.max(0, fieldTop - viewportTop));
  return delta > 0 ? scrollOffset + delta : null;
}
