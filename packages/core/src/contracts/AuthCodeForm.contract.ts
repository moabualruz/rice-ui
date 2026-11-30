import type { AuthAction, AuthFormTarget } from './authTypes.js';

// The AuthCodeForm contract: one code field with an optional choice of the credential it belongs to. Keycloak
// login-otp (`otp`, `selectedCredentialId`), recovery code input (`recoveryCodeInput`), device verification
// (`device_user_code`) and login-reset-otp (credential choice only, `fieldName` absent). Web only
// (packages/web/src/auth/AuthCodeForm.tsx): native redirects these steps to the hosted theme (docs/auth.md).

export type AuthCodeFormLabels = {
  code: string;
  credential: string;
  submit: string;
  submitting: string;
};

export const defaultAuthCodeFormLabels: AuthCodeFormLabels = {
  code: 'One-time code',
  credential: 'Device',
  submit: 'Sign in',
  submitting: 'Signing in',
};

export type AuthCodeFormProps = AuthFormTarget & {
  /** The posted name of the code field; leave out for a credential choice without a code. */
  fieldName?: string;
  /** Numeric keypad and one-time-code autofill for an OTP; free text for a recovery or device code. */
  kind: 'otp' | 'text';
  /** The credentials to choose from (more than one OTP device); posted as `credentialFieldName`. */
  credentials?: { id: string; label: string }[];
  credentialFieldName?: string;
  defaultCredentialId?: string;
  error?: string;
  actions?: AuthAction[];
  isPending?: boolean;
  onSubmit?: (values: { code: string; credentialId?: string }) => void;
  labels?: Partial<AuthCodeFormLabels>;
  testID?: string;
};
