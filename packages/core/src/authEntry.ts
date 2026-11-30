// The realm-config-driven authentication model (docs/auth.md), as @moabualruz/rice-ui-core/auth. Headless.

export type { AccountClient, AccountClientOptions, AccountFieldError, AccountProfile } from './authAccount.js';
export { AccountError, createAccountClient } from './authAccount.js';
export type { AuthFlow, AuthFlowId, AuthFlowMode, KeycloakIntent, SignInEntryView } from './authFlows.js';
export { AUTH_FLOWS, keycloakRequest, keycloakText, signInEntryView, withAuthorizationEndpoint } from './authFlows.js';
export type {
  AuthFieldProblem,
  AuthProfileConstraints,
  AuthProfileField,
  AuthProfileInput,
  AuthProfileOption,
  AuthProfileSection,
  AuthTranslate,
  KeycloakProfileAttribute,
  KeycloakProfileGroup,
  PasswordPolicyCheck,
  PasswordPolicyRuleId,
} from './authProfile.js';
export { normalizeProfileAttribute, normalizeUserProfile, passwordPolicyChecks, profileSections, profileValues, resolveText, validateProfileField } from './authProfile.js';
export type {
  AdminIdentityProviderRepresentation,
  AdminRealmRepresentation,
  AuthIdentityProvider,
  AuthLocale,
  AuthPasswordPolicy,
  AuthRealmFlags,
  AuthRealmSettings,
  AuthSettingSource,
  LoadRealmSettingsOptions,
  PublicLoginSettings,
  RealmSettingsState,
} from './authRealm.js';
export {
  AuthRealmError,
  combineRealmSettings,
  loadRealmSettings,
  localeLabel,
  parsePasswordPolicy,
  parsePublicLoginSettings,
  projectPublicLoginSettings,
  realmOfIssuer,
  useRealmSettings,
} from './authRealm.js';
