import '@moabualruz/rice-ui-tokens/themes.css';
import '@moabualruz/rice-ui-web/stylex.css';
import type { ReactNode } from 'react';
import { useI18n } from './i18n';
import type { KcContext } from './KcContext';
import * as C from './pages/CredentialPages';
import * as N from './pages/NoticePages';
import * as P from './pages/ProfilePages';
import * as S from './pages/SignInPages';

// Every Keycloak login page through rice-ui components (docs/auth.md). The switch is exhaustive over Keycloakify's page
// list: a page Keycloak adds in a later version fails the type check here instead of rendering unstyled.
export default function KcPage({ kcContext }: { kcContext: KcContext }): ReactNode {
  const { i18n } = useI18n({ kcContext });
  // Translations load asynchronously for a non-English locale; render once they are in, as Keycloakify's Template does.
  if (i18n.isFetchingTranslations) return null;
  switch (kcContext.pageId) {
    case 'login.ftl':
      return <S.Login kcContext={kcContext} i18n={i18n} />;
    case 'login-username.ftl':
      return <S.LoginUsername kcContext={kcContext} i18n={i18n} />;
    case 'login-password.ftl':
      return <S.LoginPassword kcContext={kcContext} i18n={i18n} />;
    case 'login-passkeys-conditional-authenticate.ftl':
      return <S.LoginPasskeysConditionalAuthenticate kcContext={kcContext} i18n={i18n} />;
    case 'login-reset-password.ftl':
      return <S.LoginResetPassword kcContext={kcContext} i18n={i18n} />;
    case 'register.ftl':
      return <P.Register kcContext={kcContext} i18n={i18n} />;
    case 'login-update-profile.ftl':
      return <P.LoginUpdateProfile kcContext={kcContext} i18n={i18n} />;
    case 'idp-review-user-profile.ftl':
      return <P.IdpReviewUserProfile kcContext={kcContext} i18n={i18n} />;
    case 'update-email.ftl':
      return <P.UpdateEmail kcContext={kcContext} i18n={i18n} />;
    case 'login-update-password.ftl':
      return <C.LoginUpdatePassword kcContext={kcContext} i18n={i18n} />;
    case 'login-otp.ftl':
      return <C.LoginOtp kcContext={kcContext} i18n={i18n} />;
    case 'login-config-totp.ftl':
      return <C.LoginConfigTotp kcContext={kcContext} i18n={i18n} />;
    case 'login-reset-otp.ftl':
      return <C.LoginResetOtp kcContext={kcContext} i18n={i18n} />;
    case 'login-recovery-authn-code-config.ftl':
      return <C.LoginRecoveryAuthnCodeConfig kcContext={kcContext} i18n={i18n} />;
    case 'login-recovery-authn-code-input.ftl':
      return <C.LoginRecoveryAuthnCodeInput kcContext={kcContext} i18n={i18n} />;
    case 'webauthn-authenticate.ftl':
      return <C.WebauthnAuthenticate kcContext={kcContext} i18n={i18n} />;
    case 'webauthn-register.ftl':
      return <C.WebauthnRegister kcContext={kcContext} i18n={i18n} />;
    case 'webauthn-error.ftl':
      return <C.WebauthnError kcContext={kcContext} i18n={i18n} />;
    case 'select-authenticator.ftl':
      return <C.SelectAuthenticator kcContext={kcContext} i18n={i18n} />;
    case 'login-oauth2-device-verify-user-code.ftl':
      return <C.LoginOauth2DeviceVerifyUserCode kcContext={kcContext} i18n={i18n} />;
    case 'login-x509-info.ftl':
      return <C.LoginX509Info kcContext={kcContext} i18n={i18n} />;
    case 'info.ftl':
      return <N.Info kcContext={kcContext} i18n={i18n} />;
    case 'error.ftl':
      return <N.ErrorPage kcContext={kcContext} i18n={i18n} />;
    case 'terms.ftl':
      return <N.Terms kcContext={kcContext} i18n={i18n} />;
    case 'login-verify-email.ftl':
      return <N.LoginVerifyEmail kcContext={kcContext} i18n={i18n} />;
    case 'login-page-expired.ftl':
      return <N.LoginPageExpired kcContext={kcContext} i18n={i18n} />;
    case 'logout-confirm.ftl':
      return <N.LogoutConfirm kcContext={kcContext} i18n={i18n} />;
    case 'login-idp-link-confirm.ftl':
      return <N.LoginIdpLinkConfirm kcContext={kcContext} i18n={i18n} />;
    case 'login-idp-link-confirm-override.ftl':
      return <N.LoginIdpLinkConfirmOverride kcContext={kcContext} i18n={i18n} />;
    case 'login-idp-link-email.ftl':
      return <N.LoginIdpLinkEmail kcContext={kcContext} i18n={i18n} />;
    case 'link-idp-action.ftl':
      return <N.LinkIdpAction kcContext={kcContext} i18n={i18n} />;
    case 'delete-credential.ftl':
      return <N.DeleteCredential kcContext={kcContext} i18n={i18n} />;
    case 'delete-account-confirm.ftl':
      return <N.DeleteAccountConfirm kcContext={kcContext} i18n={i18n} />;
    case 'code.ftl':
      return <N.Code kcContext={kcContext} i18n={i18n} />;
    case 'login-oauth-grant.ftl':
      return <N.LoginOauthGrant kcContext={kcContext} i18n={i18n} />;
    case 'select-organization.ftl':
      return <N.SelectOrganization kcContext={kcContext} i18n={i18n} />;
    case 'saml-post-form.ftl':
      return <N.SamlPostForm kcContext={kcContext} i18n={i18n} />;
    case 'frontchannel-logout.ftl':
      return <N.FrontchannelLogout kcContext={kcContext} i18n={i18n} />;
    default: {
      const unhandled: never = kcContext;
      return unhandled;
    }
  }
}
