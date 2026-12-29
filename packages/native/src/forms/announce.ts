import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

// An inline error is announced when it appears or changes, not on every keystroke that leaves it the same. On Android
// the error text is a polite live region (accessibilityLiveRegion) and TalkBack reads it by itself; iOS has no live
// regions, so VoiceOver gets announceForAccessibility. Both also reach the person through the control's hint, which is
// read when it takes focus.
export function useAnnounceError(error: string | undefined, prefix: string) {
  const last = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (error && error !== last.current && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(`${prefix}: ${error}`);
    last.current = error;
  }, [error, prefix]);
}

// Equal words can confirm different actions. Silence while pending and remember only the last completion.
export function useAnnounceStatus(message: string, action: string | number) {
  const last = useRef<{ message: string; action: string | number } | null>(null);
  useEffect(() => {
    // Android reads changed live region text. An equal result for a new action leaves that text unchanged.
    const changed = last.current?.message !== message;
    if (message && (changed ? Platform.OS === 'ios' : last.current?.action !== action)) AccessibilityInfo.announceForAccessibility(message);
    last.current = message ? { message, action } : null;
  }, [action, message]);
}
