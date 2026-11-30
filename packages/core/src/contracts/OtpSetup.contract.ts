import type { AuthAction, AuthFormTarget } from './authTypes.js';

// The OtpSetup contract: Keycloak login-config-totp. Scan a QR code or type the key, then confirm with a code from the
// app. Web only (packages/web/src/auth/OtpSetup.tsx): native redirects with kc_action=CONFIGURE_TOTP (docs/auth.md).
// Posted names: `totp`, `userLabel`, `logout-sessions`; `totpSecret` and `mode` travel as hidden fields.

export type OtpSetupLabels = {
  stepInstall: string;
  stepScan: string;
  stepManual: string;
  stepCode: string;
  qrAlt: string;
  key: string;
  details: string;
  code: string;
  deviceName: string;
  logoutOtherSessions: string;
  submit: string;
  submitting: string;
};

export const defaultOtpSetupLabels: OtpSetupLabels = {
  stepInstall: 'Install one of these applications on your phone:',
  stepScan: 'Open the application and scan the QR code.',
  stepManual: 'Open the application and enter the key.',
  stepCode: 'Enter the one-time code the application shows, then save.',
  qrAlt: 'QR code for the authenticator application',
  key: 'Key',
  details: 'Type {type}, algorithm {algorithm}, {digits} digits, {interval}',
  code: 'One-time code',
  deviceName: 'Device name',
  logoutOtherSessions: 'Sign out from other devices',
  submit: 'Save',
  submitting: 'Saving',
};

export type OtpSetupProps = AuthFormTarget & {
  mode: 'scan' | 'manual';
  /** The QR code as a base64 PNG (Keycloak `totp.totpSecretQrCode`). */
  qrCode?: string;
  /** The key, grouped for reading (Keycloak `totp.totpSecretEncoded`). */
  secret: string;
  /** Switches between scan and manual (Keycloak `totp.manualUrl` and `totp.qrUrl`). */
  switchMode?: AuthAction;
  supportedApps: string[];
  /** Plain-text policy details for manual entry: {type}, {algorithm}, {digits}, {interval}. */
  details?: { type: string; algorithm: string; digits: string; interval: string };
  deviceNameRequired?: boolean;
  errors?: { code?: string; deviceName?: string };
  logoutOtherSessions?: boolean | 'checked';
  actions?: AuthAction[];
  isPending?: boolean;
  onSubmit?: (values: { code: string; deviceName: string; logoutOtherSessions: boolean }) => void;
  labels?: Partial<OtpSetupLabels>;
  testID?: string;
};
