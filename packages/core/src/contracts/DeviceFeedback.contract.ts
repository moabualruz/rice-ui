import type { DeviceDisposition } from '../feedback.js';

// The DeviceFeedback contract: the one props type the web (packages/web/src/status/DeviceFeedback.tsx) and native
// (packages/native/src/status/DeviceFeedback.tsx) renderers both take (docs/STANDARD.md). It says why a device
// capability (a camera, a microphone, a location) did not deliver, through Notice, and offers the ways on: try again,
// open the settings, or enter the details by hand. Only the actions the product passes appear; all wait while busy.
// States that need no message (idle, requesting, ready, captured-local) render nothing.

export type DeviceFeedbackLabels = {
  capability: string;
  retry: string;
  settings: string;
  manual: string;
  denied: string;
  canceled: string;
  interrupted: string;
  offline: string;
  unavailable: string;
  error: string;
};

export const defaultDeviceFeedbackLabels: DeviceFeedbackLabels = {
  capability: 'camera',
  retry: 'Try again',
  settings: 'Open settings',
  manual: 'Enter details manually',
  denied: 'Access to the {capability} was denied. Allow it in settings or enter the details manually.',
  canceled: 'Nothing was captured. What you had before is unchanged.',
  interrupted: 'The {capability} was interrupted. Try again when the app is active.',
  offline: 'You are offline. What you captured stays on this device until it is sent.',
  unavailable: 'The {capability} is not available. Enter the details manually.',
  error: 'The {capability} did not work. Try again.',
};

export type DeviceFeedbackProps = {
  status: DeviceDisposition;
  /** Replaces the message of the status. */
  detail?: string;
  /** True while a retry or a permission request runs: the actions wait. */
  busy?: boolean;
  onRetry?: () => void;
  onSettings?: () => void;
  onManual?: () => void;
  labels?: Partial<DeviceFeedbackLabels>;
};
