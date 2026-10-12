import { createToastStore, type ToastContent, type ToastStore, toastAnnouncement } from '@moabualruz/rice-ui-core/toast';
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { AccessibilityInfo, Animated, Platform, Pressable, Text, View } from 'react-native';

import { toneColors } from '../status/tone.ts';
import { useTheme } from '../theme.tsx';

// The native toast host. The rules are the shared toast policy of @moabualruz/rice-ui-core/toast (the same as the web
// module): a danger toast is assertive and stays until closed, so does a toast with an action, the others close after
// 6000 ms (never below 5000), at most `limit` show at once, newest first.
//
// What the native host adds:
// - every toast is announced once when it appears (announceForAccessibility on both platforms: TalkBack does not speak
//   the text of a live region that is added together with its text, see forms/announce.ts);
// - timers pause while a finger is down on the region or a button inside it has focus, and stay paused while a screen
//   reader is on (WCAG 2.2.1: a person who navigates by swipe needs time), so a toast then waits for its Dismiss button;
// - the entrance is a short fade and slide on the token durations, which are 0 under reduce motion.
//
// Owned on purpose (ticket rice-ui-v1/16): sonner-native 0.27.0 (MIT) needs reanimated, gesture-handler,
// safe-area-context, screens, svg and worklets (six native modules), and reanimated 4.5.1 needs the worklets runtime
// for what core Animated does with the native driver (opacity and translate).

export type ToastQueue = ToastStore;
/** Makes the queue a ToastRegion shows; one per app. */
export const createToastQueue = (options: { limit?: number } = {}): ToastQueue => createToastStore(options);

export type ToastLabels = {
  /** The name of the button that closes one toast. */
  close: string;
};
export const defaultToastLabels: ToastLabels = { close: 'Dismiss' };

export type ToastRegionProps = {
  queue: ToastQueue;
  labels?: Partial<ToastLabels>;
  /** Space kept under the toasts for the home indicator or a navigation bar (bottom placement). */
  bottomInset?: number;
  /** Where the toasts sit: over the bottom or the top of the screen, or inline where the region is rendered (a panel or a catalog case). */
  placement?: 'bottom' | 'top' | 'inline';
};

function ToastView({
  id,
  content,
  labels,
  onClose,
  onHold,
  onRelease,
}: {
  id: string;
  content: ToastContent;
  labels: ToastLabels;
  onClose: () => void;
  onHold: () => void;
  onRelease: () => void;
}) {
  const t = useTheme();
  const tone = content.tone ?? 'info';
  const c = toneColors(t, tone);
  const enter = useRef(new Animated.Value(t.durBase === 0 ? 1 : 0)).current;
  useEffect(() => {
    if (t.durBase === 0) return;
    Animated.timing(enter, { toValue: 1, duration: t.durBase, useNativeDriver: true }).start();
  }, [enter, t.durBase]);
  return (
    <Animated.View
      testID={`toast-${tone}`}
      style={{
        opacity: enter,
        transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: t.sp5,
        padding: t.sp5,
        borderRadius: t.rMd,
        borderWidth: 1,
        borderStartWidth: 4,
        borderColor: t.border,
        borderStartColor: c.edge,
        backgroundColor: t.surface,
      }}
    >
      <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ color: c.fg, fontSize: t.fs2 }}>
        {c.glyph}
      </Text>
      <View
        testID={`toast-text-${tone}`}
        style={{ flex: 1, gap: t.sp2 }}
        accessible={!content.action}
        role={tone === 'danger' ? 'alert' : undefined}
        accessibilityLabel={content.action ? undefined : toastAnnouncement(content)}
      >
        <Text style={{ color: t.fg, fontSize: t.fs2, fontWeight: '600' }}>{content.title}</Text>
        {content.description ? <Text style={{ color: t.fg2, fontSize: t.fs1 }}>{content.description}</Text> : null}
      </View>
      {content.action ? (
        <Pressable
          role="button"
          accessibilityLabel={content.action.label}
          onFocus={onHold}
          onBlur={onRelease}
          onPress={() => {
            content.action?.onAction();
            onClose();
          }}
          style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: t.sp4 }}
        >
          <Text style={{ color: t.accentText, fontSize: t.fs2, fontWeight: '600' }}>{content.action.label}</Text>
        </Pressable>
      ) : null}
      <Pressable
        role="button"
        nativeID={`${id}-close`}
        accessibilityLabel={labels.close}
        onFocus={onHold}
        onBlur={onRelease}
        onPress={onClose}
        style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }}
      >
        <Text accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ color: t.fg2, fontSize: t.fs4 }}>
          ×
        </Text>
      </Pressable>
    </Animated.View>
  );
}

// ToastRegion draws the showing toasts above the screen content; render it once near the root, after the content.
export function ToastRegion({ queue, labels, bottomInset = Platform.OS === 'ios' ? 34 : 16, placement = 'bottom' }: ToastRegionProps) {
  const t = useTheme();
  const l = { ...defaultToastLabels, ...labels };
  const toasts = useSyncExternalStore(queue.subscribe, queue.getSnapshot, queue.getSnapshot);
  const holds = useRef(0);
  const reader = useRef(false);
  const apply = useCallback(() => (holds.current > 0 || reader.current ? queue.pause() : queue.resume()), [queue]);
  const hold = useCallback(() => {
    holds.current += 1;
    apply();
  }, [apply]);
  const release = useCallback(() => {
    holds.current = Math.max(0, holds.current - 1);
    apply();
  }, [apply]);

  useEffect(() => {
    let live = true;
    AccessibilityInfo.isScreenReaderEnabled().then((on) => {
      if (!live) return;
      reader.current = on;
      apply();
    });
    const sub = AccessibilityInfo.addEventListener('screenReaderChanged', (on) => {
      reader.current = on;
      apply();
    });
    return () => {
      live = false;
      sub.remove();
    };
  }, [apply]);

  const announced = useRef(new Set<string>());
  useEffect(() => {
    for (const toast of toasts) {
      if (announced.current.has(toast.key)) continue;
      announced.current.add(toast.key);
      AccessibilityInfo.announceForAccessibility(toastAnnouncement(toast.content));
    }
  }, [toasts]);

  if (toasts.length === 0) return null;
  return (
    <View
      pointerEvents="box-none"
      testID="toast-region"
      onTouchStart={hold}
      onTouchEnd={release}
      onTouchCancel={release}
      style={
        placement === 'inline'
          ? { gap: t.sp4 }
          : { position: 'absolute', start: t.sp6, end: t.sp6, gap: t.sp4, ...(placement === 'top' ? { top: t.sp6 } : { bottom: bottomInset + t.sp6 }) }
      }
    >
      {toasts.map((toast) => (
        <ToastView key={toast.key} id={toast.key} content={toast.content} labels={l} onClose={() => queue.close(toast.key)} onHold={hold} onRelease={release} />
      ))}
    </View>
  );
}
