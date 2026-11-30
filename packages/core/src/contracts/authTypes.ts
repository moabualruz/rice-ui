// Shared shapes of the authentication components (docs/auth.md). Headless: no platform import and no JSX.
//
// Two ways to submit, one contract. The Keycloak login theme posts a real HTML form to the URL Keycloak hands the page
// (`formAction`, with `hiddenFields` and named submit buttons), because Keycloak reads the form fields of its own
// templates. An app screen passes `onSubmit` or `onPress` instead and never posts to Keycloak. Native has no HTML form:
// it ignores `formAction`, `hiddenFields` and an action's `name` and `value`, and opens an `href` with the system browser.

export type AuthTone = 'success' | 'info' | 'warning' | 'error';

/** A page message, already plain text (core `keycloakText` for a realm message). */
export type AuthMessage = { tone: AuthTone; text: string };

/**
 * A link, an in-app action or a named submit button of the page form. `href` navigates (web) or opens the browser
 * (native); `onPress` runs in the app; `name` and `value` make it a submit button of the form (web theme only).
 */
export type AuthAction = {
  label: string;
  href?: string;
  onPress?: () => void;
  name?: string;
  value?: string;
  variant?: 'primary' | 'secondary' | 'link';
  testID?: string;
};

/** Where a web form posts. Native ignores both. */
export type AuthFormTarget = {
  /** The URL the form posts to (Keycloak `url.loginAction` and its siblings). Without it the form calls onSubmit. */
  formAction?: string;
  /** Hidden fields posted with the form (Keycloak `credentialId`, `totpSecret`, `generatedAt`). */
  hiddenFields?: Record<string, string>;
};

/** The words of the password policy hints, shared by UserProfileForm and PasswordUpdateForm. */
export type PasswordPolicyLabels = {
  policyHeading: string;
  policyLength: string;
  policyMaxLength: string;
  policyDigits: string;
  policyLowerCase: string;
  policyUpperCase: string;
  policySpecialChars: string;
  policyNotUsername: string;
  policyNotEmail: string;
  policyMet: string;
  policyUnmet: string;
};

export const defaultPasswordPolicyLabels: PasswordPolicyLabels = {
  policyHeading: 'Password requirements',
  policyLength: 'At least {count} characters',
  policyMaxLength: 'At most {count} characters',
  policyDigits: 'At least {count} digits',
  policyLowerCase: 'At least {count} lowercase letters',
  policyUpperCase: 'At least {count} uppercase letters',
  policySpecialChars: 'At least {count} special characters',
  policyNotUsername: 'Not the same as the username',
  policyNotEmail: 'Not the same as the email',
  policyMet: 'Met',
  policyUnmet: 'Not met',
};
