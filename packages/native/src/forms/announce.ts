import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

export interface AnnounceOptions {
  /** Whether announcements are active (default: true). When false, nothing is spoken. */
  readonly active?: boolean;
  /** Whether text already present on mount is spoken (default: true). False speaks only after a change. */
  readonly announceInitial?: boolean;
  /** Whether text already present when active turns true is spoken (default: true). False speaks only changed text. */
  readonly standing?: boolean;
  /** Wait until text stops changing for this many milliseconds before speaking (default: 0, speak immediately). */
  readonly settleMs?: number;
}

interface PendingAnnouncement {
  readonly text: string;
  readonly settleMs: number;
  readonly requiresIOS: boolean;
}

function scheduleAnnouncement(
  pending: { current: PendingAnnouncement | null },
  text: string,
  settleMs: number,
  requiresIOS: boolean,
): (() => void) | void {
  if (settleMs > 0) {
    const entry: PendingAnnouncement = { text, settleMs, requiresIOS };
    pending.current = entry;
    const timer = setTimeout(() => {
      if (pending.current === entry) pending.current = null;
      AccessibilityInfo.announceForAccessibility(text);
    }, settleMs);
    // Keep the entry while the timer is canceled so a Strict Mode effect replay can reschedule it.
    return () => clearTimeout(timer);
  }
  pending.current = null;
  AccessibilityInfo.announceForAccessibility(text);
}

// An inline error is announced when it appears or changes, not on every keystroke that leaves it the same. On Android
// the error text is a polite live region (accessibilityLiveRegion) and TalkBack reads it by itself; iOS has no live
// regions, so VoiceOver gets announceForAccessibility. Both also reach the person through the control's hint, which is
// read when it takes focus.
export function useAnnounceError(error: string | null | undefined, prefix: string, options: AnnounceOptions = {}) {
  const { active = true, announceInitial = true, standing = true, settleMs = 0 } = options;
  const mounted = useRef(false);
  const wasActive = useRef(active);
  const last = useRef<string | null | undefined>(undefined);
  const pending = useRef<PendingAnnouncement | null>(null);
  const latest = useRef({ announceInitial, prefix, settleMs, standing });
  latest.current = { announceInitial, prefix, settleMs, standing };
  useEffect(() => {
    const interrupted = pending.current;
    pending.current = null;
    const first = !mounted.current;
    mounted.current = true;
    const becameActive = !first && active && !wasActive.current;
    wasActive.current = active;
    const changed = error !== last.current;
    last.current = error;
    const { announceInitial: initial, prefix: currentPrefix, settleMs: delay, standing: speakStanding } = latest.current;
    if (first && !initial) return;
    if (!active || !error || Platform.OS !== 'ios') return;
    const text = `${currentPrefix}: ${error}`;
    if (!changed && !(becameActive && speakStanding)) {
      if (interrupted !== null && interrupted.text === text && interrupted.requiresIOS) {
        return scheduleAnnouncement(pending, interrupted.text, interrupted.settleMs, interrupted.requiresIOS);
      }
      return;
    }
    return scheduleAnnouncement(pending, text, delay, true);
  }, [active, error]);
}

// Equal words can confirm different actions. Silence while pending and remember only the last completion.
export function useAnnounceStatus(message: string | null | undefined, action: string | number = 0, options: AnnounceOptions = {}) {
  const { active = true, announceInitial = true, standing = true, settleMs = 0 } = options;
  const mounted = useRef(false);
  const wasActive = useRef(active);
  const last = useRef<{ message: string; action: string | number } | null>(null);
  const pending = useRef<PendingAnnouncement | null>(null);
  const latest = useRef({ announceInitial, settleMs, standing });
  latest.current = { announceInitial, settleMs, standing };
  useEffect(() => {
    const interrupted = pending.current;
    pending.current = null;
    const first = !mounted.current;
    mounted.current = true;
    const becameActive = !first && active && !wasActive.current;
    wasActive.current = active;
    // Android reads changed live region text. An equal result for a new action leaves that text unchanged.
    const prev = last.current;
    const changed = prev?.message !== message;
    const newAction = !changed && prev !== null && prev.action !== action;
    last.current = message ? { message, action } : null;
    const { announceInitial: initial, settleMs: delay, standing: speakStanding } = latest.current;
    if (first && !initial) return;
    if (!active || !message) return;
    const shouldAnnounce = newAction || ((changed || (becameActive && speakStanding)) && Platform.OS === 'ios');
    if (!shouldAnnounce) {
      if (
        interrupted !== null &&
        interrupted.text === message &&
        (!interrupted.requiresIOS || Platform.OS === 'ios')
      ) {
        return scheduleAnnouncement(pending, interrupted.text, interrupted.settleMs, interrupted.requiresIOS);
      }
      return;
    }
    return scheduleAnnouncement(pending, message, delay, !newAction);
  }, [action, active, message]);
}
