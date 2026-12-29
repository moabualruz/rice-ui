import { type RefObject, useEffect, useRef } from 'react';
import { AccessibilityInfo, findNodeHandle, type View } from 'react-native';

// Screen reader focus goes back to the control that opened an overlay once the overlay has left: the Android Back
// button, the iOS escape gesture and a backdrop press all close the overlay, and without this the reader starts again
// from the top of the screen. The short delay lets the modal finish leaving before the focus request is made.
const RETURN_DELAY_MS = 400;

export function restoreFocus(target: RefObject<View | null> | undefined) {
  if (!target) return;
  const timer = setTimeout(() => {
    const tag = target.current ? findNodeHandle(target.current) : null;
    if (tag) AccessibilityInfo.setAccessibilityFocus(tag);
  }, RETURN_DELAY_MS);
  return () => clearTimeout(timer);
}

/** Calls restoreFocus when `visible` turns from true to false. */
export function useRestoreFocusOnClose(visible: boolean, target: RefObject<View | null> | undefined) {
  const was = useRef(visible);
  useEffect(() => {
    const closed = was.current && !visible;
    was.current = visible;
    if (closed) return restoreFocus(target);
  }, [visible, target]);
}
