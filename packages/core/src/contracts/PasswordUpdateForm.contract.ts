import type { AuthPasswordPolicy } from '../authRealm.js';
import type { AuthAction, AuthFormTarget, PasswordPolicyLabels } from './authTypes.js';
import { defaultPasswordPolicyLabels } from './authTypes.js';

// The PasswordUpdateForm contract: a new password with its confirmation and the realm policy hints (Keycloak
// login-update-password and the reset flow). Web only (packages/web/src/auth/PasswordUpdateForm.tsx): a native app
// redirects with kc_action=UPDATE_PASSWORD (docs/auth.md). Posted names: `password-new`, `password-confirm`,
// `logout-sessions` (value `on`); an app-initiated action's cancel is an action named `cancel-aia`.

export type PasswordUpdateFormLabels = PasswordPolicyLabels & {
  newPassword: string;
  confirmPassword: string;
  mismatch: string;
  logoutOtherSessions: string;
  submit: string;
  submitting: string;
};

export const defaultPasswordUpdateFormLabels: PasswordUpdateFormLabels = {
  ...defaultPasswordPolicyLabels,
  newPassword: 'New password',
  confirmPassword: 'Confirm password',
  mismatch: 'The passwords do not match.',
  logoutOtherSessions: 'Sign out from other devices',
  submit: 'Save password',
  submitting: 'Saving',
};

export type PasswordUpdateFormProps = AuthFormTarget & {
  policy?: AuthPasswordPolicy;
  identity?: { username?: string; email?: string };
  errors?: { password?: string; passwordConfirm?: string };
  /** Shows Sign out from other devices; `checked` starts it checked. */
  logoutOtherSessions?: boolean | 'checked';
  /** Secondary actions (the app-initiated action's Cancel). */
  actions?: AuthAction[];
  isPending?: boolean;
  onSubmit?: (values: { password: string; logoutOtherSessions: boolean }) => void;
  labels?: Partial<PasswordUpdateFormLabels>;
  testID?: string;
};
