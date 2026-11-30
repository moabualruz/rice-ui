import type { AuthFormTarget } from './authTypes.js';

// The AuthenticatorList contract: Keycloak select-authenticator ("try another way"). One button per authentication
// method with its title and help text; choosing one posts `authenticationExecution` with its id. Web only
// (packages/web/src/auth/AuthenticatorList.tsx): native never sees this step (docs/auth.md).

export type AuthenticatorOption = { id: string; title: string; description?: string };

export type AuthenticatorListLabels = { heading: string };

export const defaultAuthenticatorListLabels: AuthenticatorListLabels = { heading: 'Choose how to sign in' };

export type AuthenticatorListProps = AuthFormTarget & {
  options: AuthenticatorOption[];
  /** Called with the id when there is no formAction. */
  onSelect?: (id: string) => void;
  labels?: Partial<AuthenticatorListLabels>;
  testID?: string;
};
