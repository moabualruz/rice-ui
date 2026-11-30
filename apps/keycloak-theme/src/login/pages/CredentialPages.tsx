import { keycloakText } from '@moabualruz/rice-ui-core/auth';
import { AuthCodeForm, AuthenticatorList, AuthNotice, Button, OtpSetup, PasswordUpdateForm, RecoveryCodes } from '@moabualruz/rice-ui-web';
import { useScript as useWebauthnAuthenticateScript } from 'keycloakify/login/pages/WebauthnAuthenticate.useScript';
import { useScript as useWebauthnRegisterScript } from 'keycloakify/login/pages/WebauthnRegister.useScript';
import { cancelAction, fieldError, logoutOtherSessions, passwordPolicy, policyLabels, text } from '../adapt';
import { Frame } from '../Frame';
import type { I18n } from '../i18n';
import type { KcContext } from '../KcContext';

// login-update-password, login-otp, login-config-totp, login-reset-otp, the recovery code pages, the WebAuthn pages,
// select-authenticator, login-oauth2-device-verify-user-code and login-x509-info.

type PageOf<P extends KcContext['pageId']> = { kcContext: Extract<KcContext, { pageId: P }>; i18n: I18n };

const WEBAUTHN_BUTTON = 'authenticateWebAuthnButton';
const REGISTER_BUTTON = 'registerWebAuthn';

export function LoginUpdatePassword({ kcContext, i18n }: PageOf<'login-update-password.ftl'>) {
  const password = fieldError(kcContext, 'password');
  const confirm = fieldError(kcContext, 'password-confirm');
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'updatePasswordTitle')} hideMessageForFields={['password', 'password-confirm']}>
      <PasswordUpdateForm
        formAction={kcContext.url.loginAction}
        policy={passwordPolicy(kcContext)}
        {...(password || confirm ? { errors: { ...(password ? { password } : {}), ...(confirm ? { passwordConfirm: confirm } : {}) } } : {})}
        logoutOtherSessions={logoutOtherSessions(kcContext)}
        actions={cancelAction(kcContext, i18n)}
        labels={{
          ...policyLabels(i18n),
          newPassword: text(i18n, 'passwordNew'),
          confirmPassword: text(i18n, 'passwordConfirm'),
          mismatch: text(i18n, 'ricePasswordMismatch'),
          logoutOtherSessions: text(i18n, 'logoutOtherSessions'),
          submit: text(i18n, 'doSubmit'),
          submitting: text(i18n, 'riceSubmitting'),
        }}
      />
    </Frame>
  );
}

export function LoginOtp({ kcContext, i18n }: PageOf<'login-otp.ftl'>) {
  const { otpLogin, url } = kcContext;
  const error = fieldError(kcContext, 'totp');
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'doLogIn')} hideMessageForFields={['totp']}>
      <AuthCodeForm
        formAction={url.loginAction}
        fieldName="otp"
        kind="otp"
        credentials={otpLogin.userOtpCredentials.length > 1 ? otpLogin.userOtpCredentials.map(({ id, userLabel }) => ({ id, label: keycloakText(userLabel) })) : []}
        credentialFieldName="selectedCredentialId"
        {...(otpLogin.selectedCredentialId ? { defaultCredentialId: otpLogin.selectedCredentialId } : {})}
        {...(error ? { error } : {})}
        labels={{ code: text(i18n, 'loginOtpOneTime'), submit: text(i18n, 'doLogIn'), submitting: text(i18n, 'riceSubmitting') }}
      />
    </Frame>
  );
}

export function LoginConfigTotp({ kcContext, i18n }: PageOf<'login-config-totp.ftl'>) {
  const { totp, mode, url } = kcContext;
  const manual = mode === 'manual';
  const code = fieldError(kcContext, 'totp');
  const device = fieldError(kcContext, 'userLabel');
  const { policy } = totp;
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'loginTotpTitle')} hideMessageForFields={['totp', 'userLabel']}>
      <OtpSetup
        testID="otp"
        formAction={url.loginAction}
        hiddenFields={{ totpSecret: totp.totpSecret, ...(mode ? { mode } : {}) }}
        mode={manual ? 'manual' : 'scan'}
        qrCode={totp.totpSecretQrCode}
        secret={totp.totpSecretEncoded}
        switchMode={{ label: text(i18n, manual ? 'loginTotpScanBarcode' : 'loginTotpUnableToScan'), href: manual ? totp.qrUrl : totp.manualUrl, variant: 'link' }}
        supportedApps={totp.supportedApplications.map((app) => text(i18n, app))}
        details={{
          type: text(i18n, `loginTotp.${policy.type}`),
          algorithm: policy.getAlgorithmKey(),
          digits: String(policy.digits),
          interval: policy.type === 'totp' ? `${text(i18n, 'loginTotpInterval')} ${policy.period}` : `${text(i18n, 'loginTotpCounter')} ${policy.initialCounter}`,
        }}
        deviceNameRequired={totp.otpCredentials.length >= 1}
        {...(code || device ? { errors: { ...(code ? { code } : {}), ...(device ? { deviceName: device } : {}) } } : {})}
        logoutOtherSessions={logoutOtherSessions(kcContext)}
        actions={cancelAction(kcContext, i18n)}
        labels={{
          stepInstall: text(i18n, 'loginTotpStep1'),
          stepScan: text(i18n, 'loginTotpStep2'),
          stepManual: text(i18n, 'loginTotpManualStep2'),
          stepCode: text(i18n, 'loginTotpStep3'),
          qrAlt: text(i18n, 'riceQrAlt'),
          key: text(i18n, 'loginTotpManualStep2'),
          details: text(i18n, 'riceOtpDetails'),
          code: text(i18n, 'authenticatorCode'),
          deviceName: text(i18n, 'loginTotpDeviceName'),
          logoutOtherSessions: text(i18n, 'logoutOtherSessions'),
          submit: text(i18n, 'doSubmit'),
          submitting: text(i18n, 'riceSubmitting'),
        }}
      />
    </Frame>
  );
}

export function LoginResetOtp({ kcContext, i18n }: PageOf<'login-reset-otp.ftl'>) {
  const { configuredOtpCredentials, url } = kcContext;
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'doLogIn')}>
      <AuthNotice paragraphs={[text(i18n, 'otp-reset-description')]} />
      <AuthCodeForm
        formAction={url.loginAction}
        kind="text"
        credentials={configuredOtpCredentials.userOtpCredentials.map(({ id, userLabel }) => ({ id, label: keycloakText(userLabel) }))}
        credentialFieldName="selectedCredentialId"
        defaultCredentialId={configuredOtpCredentials.selectedCredentialId}
        labels={{ submit: text(i18n, 'doSubmit'), submitting: text(i18n, 'riceSubmitting') }}
      />
    </Frame>
  );
}

export function LoginRecoveryAuthnCodeConfig({ kcContext, i18n }: PageOf<'login-recovery-authn-code-config.ftl'>) {
  const bean = kcContext.recoveryAuthnCodesConfigBean;
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'recovery-code-config-header')}>
      <AuthNotice tone="warning" paragraphs={[text(i18n, 'recovery-code-config-warning-title'), text(i18n, 'recovery-code-config-warning-message')]} />
      <RecoveryCodes
        formAction={kcContext.url.loginAction}
        hiddenFields={{
          generatedRecoveryAuthnCodes: bean.generatedRecoveryAuthnCodesAsString,
          generatedAt: String(bean.generatedAt),
          userLabel: text(i18n, 'recovery-codes-label-default'),
        }}
        codes={bean.generatedRecoveryAuthnCodesList}
        fileName="recovery-codes.txt"
        logoutOtherSessions={logoutOtherSessions(kcContext)}
        actions={kcContext.isAppInitiatedAction ? [{ label: text(i18n, 'recovery-codes-action-cancel'), name: 'cancel-aia', value: 'true', variant: 'secondary' }] : []}
        labels={{
          intro: text(i18n, 'recovery-code-config-warning-message'),
          list: text(i18n, 'recovery-code-config-header'),
          copy: text(i18n, 'recovery-codes-copy'),
          copied: text(i18n, 'riceCodesCopied'),
          download: text(i18n, 'recovery-codes-download'),
          confirm: text(i18n, 'recovery-codes-confirmation-message'),
          logoutOtherSessions: text(i18n, 'logoutOtherSessions'),
          submit: text(i18n, 'recovery-codes-action-complete'),
          submitting: text(i18n, 'riceSubmitting'),
        }}
      />
    </Frame>
  );
}

export function LoginRecoveryAuthnCodeInput({ kcContext, i18n }: PageOf<'login-recovery-authn-code-input.ftl'>) {
  const error = fieldError(kcContext, 'recoveryCodeInput');
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'auth-recovery-code-header')} hideMessageForFields={['recoveryCodeInput']}>
      <AuthCodeForm
        formAction={kcContext.url.loginAction}
        fieldName="recoveryCodeInput"
        kind="text"
        {...(error ? { error } : {})}
        labels={{
          code: text(i18n, 'auth-recovery-code-prompt', kcContext.recoveryAuthnCodesInputBean.codeNumber),
          submit: text(i18n, 'doLogIn'),
          submitting: text(i18n, 'riceSubmitting'),
        }}
      />
    </Frame>
  );
}

function WebauthnHiddenForm({ id, action, names }: { id: string; action: string; names: string[] }) {
  return (
    <form id={id} action={action} method="post" hidden>
      {names.map((name) => (
        <input key={name} type="hidden" id={name} name={name} />
      ))}
    </form>
  );
}

export function WebauthnAuthenticate({ kcContext, i18n }: PageOf<'webauthn-authenticate.ftl'>) {
  const { url, authenticators, shouldDisplayAuthenticators } = kcContext;
  useWebauthnAuthenticateScript({ authButtonId: WEBAUTHN_BUTTON, kcContext, i18n });
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'webauthn-login-title')}>
      <WebauthnHiddenForm id="webauth" action={url.loginAction} names={['clientDataJSON', 'authenticatorData', 'signature', 'credentialId', 'userHandle', 'error']} />
      {authenticators.authenticators.length ? (
        <form id="authn_select" hidden>
          {authenticators.authenticators.map((a) => (
            <input key={a.credentialId} type="hidden" name="authn_use_chk" value={a.credentialId} />
          ))}
        </form>
      ) : null}
      <AuthNotice
        paragraphs={shouldDisplayAuthenticators ? [text(i18n, authenticators.authenticators.length > 1 ? 'webauthn-available-authenticators' : 'webauthn-login-title')] : []}
        items={shouldDisplayAuthenticators ? authenticators.authenticators.map((a) => keycloakText(a.label)) : []}
      />
      <span id={WEBAUTHN_BUTTON}>
        <Button variant="primary">{text(i18n, 'webauthn-doAuthenticate')}</Button>
      </span>
    </Frame>
  );
}

export function WebauthnRegister({ kcContext, i18n }: PageOf<'webauthn-register.ftl'>) {
  const { url, isSetRetry, isAppInitiatedAction } = kcContext;
  useWebauthnRegisterScript({ authButtonId: REGISTER_BUTTON, kcContext, i18n });
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'webauthn-registration-title')}>
      <WebauthnHiddenForm
        id="register"
        action={url.loginAction}
        names={['clientDataJSON', 'attestationObject', 'publicKeyCredentialId', 'authenticatorLabel', 'transports', 'error']}
      />
      <span id={REGISTER_BUTTON}>
        <Button variant="primary">{text(i18n, 'doRegisterSecurityKey')}</Button>
      </span>
      {!isSetRetry && isAppInitiatedAction ? (
        <AuthNotice paragraphs={[]} formAction={url.loginAction} actions={[{ label: text(i18n, 'doCancel'), name: 'cancel-aia', value: 'true', variant: 'secondary' }]} />
      ) : null}
    </Frame>
  );
}

export function WebauthnError({ kcContext, i18n }: PageOf<'webauthn-error.ftl'>) {
  const { url, isAppInitiatedAction } = kcContext;
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'webauthn-error-title')}>
      <AuthNotice
        tone="error"
        paragraphs={[]}
        formAction={url.loginAction}
        hiddenFields={{ isSetRetry: 'retry', authenticationExecution: kcContext.execution }}
        actions={[
          { label: text(i18n, 'doTryAgain'), name: 'try-again', value: 'true', variant: 'primary' },
          ...(isAppInitiatedAction ? [{ label: text(i18n, 'doCancel'), name: 'cancel-aia', value: 'true', variant: 'secondary' as const }] : []),
        ]}
      />
    </Frame>
  );
}

export function SelectAuthenticator({ kcContext, i18n }: PageOf<'select-authenticator.ftl'>) {
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'loginChooseAuthenticator')}>
      <AuthenticatorList
        formAction={kcContext.url.loginAction}
        options={kcContext.auth.authenticationSelections.map((selection) => ({
          id: selection.authExecId,
          title: text(i18n, selection.displayName),
          description: text(i18n, selection.helpText),
        }))}
        labels={{ heading: text(i18n, 'loginChooseAuthenticator') }}
      />
    </Frame>
  );
}

export function LoginOauth2DeviceVerifyUserCode({ kcContext, i18n }: PageOf<'login-oauth2-device-verify-user-code.ftl'>) {
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'oauth2DeviceVerificationTitle')}>
      <AuthCodeForm
        formAction={kcContext.url.oauth2DeviceVerificationAction}
        fieldName="device_user_code"
        kind="text"
        labels={{ code: text(i18n, 'verifyOAuth2DeviceUserCode'), submit: text(i18n, 'doSubmit'), submitting: text(i18n, 'riceSubmitting') }}
      />
    </Frame>
  );
}

export function LoginX509Info({ kcContext, i18n }: PageOf<'login-x509-info.ftl'>) {
  const { x509, url } = kcContext;
  const data = x509.formData;
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'doLogIn')}>
      <AuthNotice
        paragraphs={[
          `${text(i18n, 'clientCertificate')} ${keycloakText(data.subjectDN) || text(i18n, 'noCertificate')}`,
          ...(data.isUserEnabled && data.username ? [`${text(i18n, 'doX509Login')} ${keycloakText(data.username)}`] : []),
        ]}
        formAction={url.loginAction}
        actions={[
          { label: text(i18n, 'doContinue'), name: 'login', value: 'true', variant: 'primary' },
          ...(data.isUserEnabled ? [{ label: text(i18n, 'doIgnore'), name: 'cancel', value: 'true', variant: 'secondary' as const }] : []),
        ]}
      />
    </Frame>
  );
}
