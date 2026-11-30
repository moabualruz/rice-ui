import type { AuthAction, AuthFormTarget } from './authTypes.js';

// The LoginForm contract: the identifier, password and remember-me form of the Keycloak login, username and password
// pages, and the in-app sign-in entry (identifier only, or nothing but the button). Web
// (packages/web/src/auth/LoginForm.tsx) and native (packages/native/src/auth/LoginForm.tsx) renderers.
// Posted field names are Keycloak's: `username`, `password`, `rememberMe` (value `on`).

export type LoginIdentifier = 'none' | 'username' | 'email' | 'usernameOrEmail';

export type LoginFormValues = { username: string; password: string; rememberMe: boolean };

export type LoginFormLabels = {
  username: string;
  email: string;
  usernameOrEmail: string;
  password: string;
  rememberMe: string;
  submit: string;
  submitting: string;
};

export const defaultLoginFormLabels: LoginFormLabels = {
  username: 'Username',
  email: 'Email',
  usernameOrEmail: 'Username or email',
  password: 'Password',
  rememberMe: 'Remember me',
  submit: 'Sign in',
  submitting: 'Signing in',
};

export type LoginFormProps = AuthFormTarget & {
  /** Which identifier the realm accepts; `none` when Keycloak already knows the user or the app sends no login_hint. */
  identifier: LoginIdentifier;
  /** Shows the password field (false on the username-only page and the in-app entry). */
  password: boolean;
  /** Shows Remember me (realm `rememberMe`); `checked` starts it checked. */
  rememberMe?: boolean | 'checked';
  defaultUsername?: string;
  /** Field errors, plain text (Keycloak `messagesPerField` for username and password). */
  errors?: { username?: string; password?: string };
  /** The Forgot password link (realm `resetPasswordAllowed`). */
  resetPassword?: AuthAction;
  /** Shows the submit as busy and blocks a second submit. */
  isPending?: boolean;
  /** Called with the values when there is no formAction (in-app). */
  onSubmit?: (values: LoginFormValues) => void;
  labels?: Partial<LoginFormLabels>;
  testID?: string;
};
