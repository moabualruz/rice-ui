import { AccessibilityInfo } from 'react-native';

export function watchAccessibilitySetting(event: 'reduceMotionChanged' | 'screenReaderChanged', update: (on: boolean) => void) {
  let initial = true;
  const subscription = AccessibilityInfo.addEventListener(event, (on) => {
    initial = false;
    update(on);
  });
  const read = event === 'reduceMotionChanged' ? AccessibilityInfo.isReduceMotionEnabled() : AccessibilityInfo.isScreenReaderEnabled();
  read.then(
    (on) => {
      if (initial) update(on);
    },
    // Keep the current value until the listener receives a change.
    () => undefined,
  );
  return () => {
    initial = false;
    subscription.remove();
  };
}
