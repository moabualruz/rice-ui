// The IdentityProviderList contract: the "or sign in with" buttons of the realm's identity providers. Web
// (packages/web/src/auth/IdentityProviderList.tsx) and native (packages/native/src/auth/IdentityProviderList.tsx).
// Each button names its provider in text; no brand logo is drawn. Renders nothing for an empty list.

export type IdentityProviderItem = {
  alias: string;
  /** Plain text (core `keycloakText`). */
  displayName: string;
  providerId?: string;
  /** The theme's broker login URL (Keycloak `social.providers[].loginUrl`); an app passes onSelect instead. */
  href?: string;
};

export type IdentityProviderListLabels = {
  heading: string;
  /** The accessible name of one button; {provider} is the display name. */
  continueWith: string;
};

export const defaultIdentityProviderListLabels: IdentityProviderListLabels = {
  heading: 'Or sign in with',
  continueWith: 'Sign in with {provider}',
};

export type IdentityProviderListProps = {
  providers: IdentityProviderItem[];
  /** Called with the alias when a provider has no href (in-app: start the request with kc_idp_hint). */
  onSelect?: (alias: string) => void;
  isDisabled?: boolean;
  labels?: Partial<IdentityProviderListLabels>;
  testID?: string;
};
