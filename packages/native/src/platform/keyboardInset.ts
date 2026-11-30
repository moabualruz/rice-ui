// Keyboard insets for scroll areas (moved from AirFVR's kit). Android edge-to-edge hosts keep the window full height when
// the keyboard opens, so adjustResize no longer shrinks a scroll view: the scroll area gains bottom padding equal to the
// keyboard height and lifts the focused field above the keyboard top. iOS insets natively
// (automaticallyAdjustKeyboardInsets), so every other platform reports no inset. Pure functions over a Keyboard-shaped
// event source, so they are tested without a device.

export type KeyboardFrame = { height: number; screenY: number };

export type KeyboardEvents = {
  addListener(event: 'keyboardDidShow' | 'keyboardDidHide' | 'keyboardDidChangeFrame', listener: (event: { endCoordinates: KeyboardFrame }) => void): { remove(): void };
};

/** Tallest on-screen keyboard frame that is only a shortcuts or accessory bar, not a software keyboard. */
const KEYBOARD_BAR_MAX_HEIGHT = 120;

/**
 * iOS: calls onHidden when a full software keyboard collapses to a bar while its input keeps focus (iPad Hide keyboard).
 * The next touch would collapse the bar and re-inset the scroll area mid-press, so the caller ends editing at the hide.
 * A bar that never followed a full keyboard (a hardware keyboard) keeps focus.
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

/** Bottom padding a scroll area needs while the keyboard covers it. */
export function keyboardInsetFor(platform: string, frame: KeyboardFrame | null): number {
  return platform === 'android' && frame ? Math.max(0, frame.height) : 0;
}

/** Subscribes to keyboard show and hide on Android only; the callback receives null when hidden. */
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
  /** Focused field top and bottom in window coordinates. */
  fieldTop: number;
  fieldBottom: number;
  /** Scroll area top in window coordinates. */
  viewportTop: number;
  keyboardTop: number;
  scrollOffset: number;
  /** Space kept below the field for its validation message. */
  margin: number;
};

/** Scroll offset that lifts the field and its message above the keyboard, or null when it is already visible. */
export function revealOffset({ fieldTop, fieldBottom, viewportTop, keyboardTop, scrollOffset, margin }: RevealInput): number | null {
  const overlap = fieldBottom + margin - keyboardTop;
  if (overlap <= 0) return null;
  // Never push the field's own top out of the scroll area.
  const delta = Math.min(overlap, Math.max(0, fieldTop - viewportTop));
  return delta > 0 ? scrollOffset + delta : null;
}
