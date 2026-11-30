import { createContext, createElement, type ReactNode, useContext, useMemo } from 'react';

import type { ToastContent, ToastTone } from './toast.js';

// Device feedback behind a platform adapter: a short haptic and a toast for the outcome of an action. The kit holds the
// rules and the product supplies the platform pieces through FeedbackProvider, so a component that confirms an action
// calls useFeedback().notify and never imports a haptics module:
//
//   - `haptic` is the device signal (rice-ui-native offers vibrationHaptics on React Native's Vibration; a product
//     with expo-haptics passes its own); without one, haptics do nothing (web and Tauri have no reliable haptics);
//   - `toast` shows the message (the `show` of a web or native ToastQueue); without one, notify only signals;
//   - notify picks the haptic from the toast tone, so success, warning and error feel different and the words carry
//     the meaning for a person who does not feel them.
//
// Headless: React context only, no platform import and no JSX.

export type HapticKind = 'selection' | 'success' | 'warning' | 'error';

export type FeedbackAdapter = {
  haptic?: (kind: HapticKind) => void;
  toast?: (content: ToastContent) => unknown;
};

export type Feedback = {
  /** Fires a haptic signal; nothing happens without an adapter. */
  haptic(kind: HapticKind): void;
  /** Shows a toast through the adapter and fires the haptic that matches its tone. */
  notify(content: ToastContent): void;
};

/** The haptic that matches a toast tone: info is a light selection tick. */
export function hapticForTone(tone: ToastTone | undefined): HapticKind {
  switch (tone) {
    case 'success':
      return 'success';
    case 'warn':
      return 'warning';
    case 'danger':
      return 'error';
    default:
      return 'selection';
  }
}

/** createFeedback binds an adapter; a throwing haptic never stops the toast. */
export function createFeedback(adapter: FeedbackAdapter = {}): Feedback {
  const haptic = (kind: HapticKind) => {
    try {
      adapter.haptic?.(kind);
    } catch {
      // A missing or refused vibrator is not an error of the action the person took.
    }
  };
  return {
    haptic,
    notify(content) {
      adapter.toast?.(content);
      haptic(hapticForTone(content.tone));
    },
  };
}

const FeedbackContext = createContext<Feedback>(createFeedback());

export type FeedbackProviderProps = { adapter: FeedbackAdapter; children?: ReactNode };

/** FeedbackProvider supplies the platform adapter to every useFeedback below it. */
export function FeedbackProvider({ adapter, children }: FeedbackProviderProps) {
  const value = useMemo(() => createFeedback(adapter), [adapter]);
  return createElement(FeedbackContext.Provider, { value }, children);
}

/** useFeedback returns the nearest provider's feedback, or one that does nothing outside a provider. */
export function useFeedback(): Feedback {
  return useContext(FeedbackContext);
}

/** Where a device capability (camera, microphone, location) stands; the failure states have a DeviceFeedback message. */
export type DeviceDisposition = 'idle' | 'requesting' | 'ready' | 'captured-local' | 'denied' | 'canceled' | 'interrupted' | 'offline' | 'unavailable' | 'error';

/** The dispositions DeviceFeedback has words for; the others render nothing. */
export type DeviceFailure = Extract<DeviceDisposition, 'denied' | 'canceled' | 'interrupted' | 'offline' | 'unavailable' | 'error'>;

const FAILURES: ReadonlySet<DeviceDisposition> = new Set(['denied', 'canceled', 'interrupted', 'offline', 'unavailable', 'error']);
export const isDeviceFailure = (status: DeviceDisposition): status is DeviceFailure => FAILURES.has(status);

/** The tone of a device failure: denied and error are danger, a canceled pick is info, the rest warn. */
export const deviceTone = (status: DeviceFailure): ToastTone => (status === 'denied' || status === 'error' ? 'danger' : status === 'canceled' ? 'info' : 'warn');

/**
 * classifyDeviceFailure maps a rejected getUserMedia, Expo permission or picker error to a disposition by its standard
 * DOMException name; an unknown error is `error`.
 */
export function classifyDeviceFailure(error: unknown): DeviceFailure {
  const name = error && typeof error === 'object' && 'name' in error ? String(error.name) : '';
  if (['NotAllowedError', 'PermissionDeniedError', 'SecurityError'].includes(name)) return 'denied';
  if (['NotFoundError', 'DevicesNotFoundError', 'NotSupportedError', 'OverconstrainedError', 'NotReadableError'].includes(name)) return 'unavailable';
  if (name === 'AbortError') return 'interrupted';
  return 'error';
}
