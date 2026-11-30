import { type BackOwnerKind, useBackOwner } from '@moabualruz/rice-ui-core/navigation';
import { useCallback, useEffect, useRef } from 'react';
import { Keyboard } from 'react-native';

// Keyboard-first overlay dismissal (moved from AirFVR's kit). A React Native Modal takes the Android back button and the
// iOS escape gesture before the app does, so the overlay keeps the platform order itself: a Back while the keyboard is
// open closes the keyboard only, and the Back that closed a keyboard a moment ago (a double report) does not also close
// the overlay. While the overlay is open it owns in-app Back (requestBack in @moabualruz/rice-ui-core/navigation).

/** Window after a keyboard hide in which a second Back report is treated as the same press. */
export const KEYBOARD_BACK_GRACE_MS = 500;

/** kind is the Back owner the overlay registers as: `overlay` for a dialog or drawer, `menu` for a menu. */
export function useOverlayDismissal(open: boolean, onDismiss: () => void, kind: Extract<BackOwnerKind, 'overlay' | 'menu'> = 'overlay'): () => void {
  const latest = useRef(onDismiss);
  latest.current = onDismiss;
  const hiddenAt = useRef(Number.NEGATIVE_INFINITY);
  useEffect(() => {
    const hidden = Keyboard.addListener('keyboardDidHide', () => {
      hiddenAt.current = Date.now();
    });
    return () => hidden.remove();
  }, []);
  const dismiss = useCallback(() => {
    if (Keyboard.isVisible()) {
      Keyboard.dismiss();
      return;
    }
    if (Date.now() - hiddenAt.current < KEYBOARD_BACK_GRACE_MS) return;
    latest.current();
  }, []);
  useBackOwner(kind, open, dismiss);
  return dismiss;
}
