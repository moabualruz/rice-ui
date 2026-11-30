import type { AuthAction, AuthFormTarget } from './authTypes.js';

// The RecoveryCodes contract: Keycloak login-recovery-authn-code-config. The generated codes, numbered, with copy and
// download, and a confirmation that they are saved before the form can be submitted. Web only
// (packages/web/src/auth/RecoveryCodes.tsx): native redirects with kc_action=CONFIGURE_RECOVERY_AUTHN_CODES.
// Posted names: `logout-sessions`; `generatedRecoveryAuthnCodes`, `generatedAt` and `userLabel` as hidden fields.

export type RecoveryCodesLabels = {
  intro: string;
  list: string;
  copy: string;
  copied: string;
  download: string;
  confirm: string;
  logoutOtherSessions: string;
  submit: string;
  submitting: string;
};

export const defaultRecoveryCodesLabels: RecoveryCodesLabels = {
  intro: 'Keep these codes somewhere safe. Each code signs you in once if you lose your other sign-in method.',
  list: 'Recovery codes',
  copy: 'Copy codes',
  copied: 'Codes copied',
  download: 'Download codes',
  confirm: 'I have saved these codes',
  logoutOtherSessions: 'Sign out from other devices',
  submit: 'Continue',
  submitting: 'Saving',
};

export type RecoveryCodesProps = AuthFormTarget & {
  codes: string[];
  /** The download file name. */
  fileName?: string;
  logoutOtherSessions?: boolean | 'checked';
  actions?: AuthAction[];
  isPending?: boolean;
  onSubmit?: (values: { logoutOtherSessions: boolean }) => void;
  labels?: Partial<RecoveryCodesLabels>;
  testID?: string;
};
