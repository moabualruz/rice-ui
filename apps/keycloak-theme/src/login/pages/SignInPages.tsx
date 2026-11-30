import { AuthNotice, Button, IdentityProviderList, LoginForm, PageText } from '@moabualruz/rice-ui-web';
import { useScript as useLoginScript } from 'keycloakify/login/pages/Login.useScript';
import { useScript as usePasskeyScript } from 'keycloakify/login/pages/LoginPasskeysConditionalAuthenticate.useScript';
import { useScript as usePasswordScript } from 'keycloakify/login/pages/LoginPassword.useScript';
import { useScript as useUsernameScript } from 'keycloakify/login/pages/LoginUsername.useScript';
import { fieldError, identifierOf, identityProviders, loginLabels, text } from '../adapt';
import { Frame } from '../Frame';
import type { I18n } from '../i18n';
import type { KcContext } from '../KcContext';

// login, login-username, login-password, login-passkeys-conditional-authenticate and login-reset-password.

type PageOf<P extends KcContext['pageId']> = { kcContext: Extract<KcContext, { pageId: P }>; i18n: I18n };

const PASSKEY_BUTTON = 'authenticateWebAuthnButton';

/** The hidden form Keycloak's WebAuthn script fills by element id and submits. */
function PasskeyForm({ action, credentials, i18n }: { action: string; credentials: string[]; i18n: I18n }) {
  return (
    <>
      <form id="webauth" action={action} method="post" hidden>
        {['clientDataJSON', 'authenticatorData', 'signature', 'credentialId', 'userHandle', 'error'].map((name) => (
          <input key={name} type="hidden" id={name} name={name} />
        ))}
      </form>
      {credentials.length ? (
        <form id="authn_select" hidden>
          {credentials.map((id) => (
            <input key={id} type="hidden" name="authn_use_chk" readOnly value={id} />
          ))}
        </form>
      ) : null}
      {/* The script listens on this element by id; the click of the kit button inside bubbles to it. */}
      <span id={PASSKEY_BUTTON}>
        <Button variant="secondary">{text(i18n, 'passkey-doAuthenticate')}</Button>
      </span>
    </>
  );
}

function RegisterPrompt({
  kcContext,
  i18n,
}: {
  kcContext: { realm: { password?: boolean; registrationAllowed?: boolean }; registrationDisabled?: boolean; url: { registrationUrl?: string } };
  i18n: I18n;
}) {
  const { realm, registrationDisabled, url } = kcContext;
  if (!(realm.password !== false && realm.registrationAllowed && !registrationDisabled && url.registrationUrl)) return null;
  return <AuthNotice paragraphs={[text(i18n, 'noAccount')]} actions={[{ label: text(i18n, 'doRegister'), href: url.registrationUrl, variant: 'link' }]} />;
}

export function Login({ kcContext, i18n }: PageOf<'login.ftl'>) {
  const { realm, url, usernameHidden, login, auth, social, enableWebAuthnConditionalUI, authenticators } = kcContext;
  useLoginScript({ webAuthnButtonId: PASSKEY_BUTTON, kcContext, i18n });
  const error = fieldError(kcContext, 'username', 'password');
  return (
    <Frame
      kcContext={kcContext}
      i18n={i18n}
      title={text(i18n, 'loginAccountTitle')}
      hideMessageForFields={['username', 'password']}
      footer={<RegisterPrompt kcContext={kcContext} i18n={i18n} />}
    >
      {realm.password ? (
        <LoginForm
          formAction={url.loginAction}
          hiddenFields={auth?.selectedCredential ? { credentialId: auth.selectedCredential } : {}}
          identifier={identifierOf(realm, usernameHidden)}
          password
          rememberMe={realm.rememberMe && !usernameHidden ? (login.rememberMe === 'on' ? 'checked' : true) : false}
          defaultUsername={login.username ?? ''}
          {...(error ? { errors: usernameHidden ? { password: error } : { username: error, password: error } } : {})}
          {...(realm.resetPasswordAllowed ? { resetPassword: { label: text(i18n, 'doForgotPassword'), href: url.loginResetCredentialsUrl, variant: 'link' as const } } : {})}
          labels={loginLabels(i18n)}
        />
      ) : null}
      {enableWebAuthnConditionalUI ? <PasskeyForm action={url.loginAction} credentials={(authenticators?.authenticators ?? []).map((a) => a.credentialId)} i18n={i18n} /> : null}
      <IdentityProviderList
        providers={identityProviders(social)}
        labels={{ heading: text(i18n, 'identity-provider-login-label'), continueWith: text(i18n, 'riceIdpContinueWith') }}
      />
    </Frame>
  );
}

export function LoginUsername({ kcContext, i18n }: PageOf<'login-username.ftl'>) {
  const { realm, url, usernameHidden, login, social, enableWebAuthnConditionalUI, authenticators } = kcContext;
  useUsernameScript({ webAuthnButtonId: PASSKEY_BUTTON, kcContext, i18n });
  const error = fieldError(kcContext, 'username');
  return (
    <Frame
      kcContext={kcContext}
      i18n={i18n}
      title={text(i18n, 'loginAccountTitle')}
      hideMessageForFields={['username']}
      footer={<RegisterPrompt kcContext={kcContext} i18n={i18n} />}
    >
      <LoginForm
        formAction={url.loginAction}
        identifier={identifierOf(realm, usernameHidden)}
        password={false}
        rememberMe={realm.rememberMe && !usernameHidden ? (login.rememberMe === 'on' ? 'checked' : true) : false}
        defaultUsername={login.username ?? ''}
        {...(error ? { errors: { username: error } } : {})}
        labels={loginLabels(i18n)}
      />
      {enableWebAuthnConditionalUI ? <PasskeyForm action={url.loginAction} credentials={(authenticators?.authenticators ?? []).map((a) => a.credentialId)} i18n={i18n} /> : null}
      <IdentityProviderList
        providers={identityProviders(social)}
        labels={{ heading: text(i18n, 'identity-provider-login-label'), continueWith: text(i18n, 'riceIdpContinueWith') }}
      />
    </Frame>
  );
}

export function LoginPassword({ kcContext, i18n }: PageOf<'login-password.ftl'>) {
  const { realm, url, enableWebAuthnConditionalUI, authenticators } = kcContext;
  usePasswordScript({ webAuthnButtonId: PASSKEY_BUTTON, kcContext, i18n });
  const error = fieldError(kcContext, 'password');
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'doLogIn')} hideMessageForFields={['password']}>
      <LoginForm
        formAction={url.loginAction}
        identifier="none"
        password
        {...(error ? { errors: { password: error } } : {})}
        {...(realm.resetPasswordAllowed ? { resetPassword: { label: text(i18n, 'doForgotPassword'), href: url.loginResetCredentialsUrl, variant: 'link' as const } } : {})}
        labels={loginLabels(i18n)}
      />
      {enableWebAuthnConditionalUI ? <PasskeyForm action={url.loginAction} credentials={(authenticators?.authenticators ?? []).map((a) => a.credentialId)} i18n={i18n} /> : null}
    </Frame>
  );
}

export function LoginPasskeysConditionalAuthenticate({ kcContext, i18n }: PageOf<'login-passkeys-conditional-authenticate.ftl'>) {
  const { url, usernameHidden, login, authenticators } = kcContext;
  usePasskeyScript({ authButtonId: PASSKEY_BUTTON, kcContext, i18n });
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'passkey-login-title')} footer={<RegisterPrompt kcContext={kcContext} i18n={i18n} />}>
      {!usernameHidden ? (
        <LoginForm formAction={url.loginAction} identifier="usernameOrEmail" password={false} defaultUsername={login.username ?? ''} labels={loginLabels(i18n)} />
      ) : null}
      <PasskeyForm action={url.loginAction} credentials={(authenticators?.authenticators ?? []).map((a) => a.credentialId)} i18n={i18n} />
    </Frame>
  );
}

export function LoginResetPassword({ kcContext, i18n }: PageOf<'login-reset-password.ftl'>) {
  const { realm, url, auth } = kcContext;
  const error = fieldError(kcContext, 'username');
  return (
    <Frame
      kcContext={kcContext}
      i18n={i18n}
      title={text(i18n, 'emailForgotTitle')}
      hideMessageForFields={['username']}
      footer={<AuthNotice paragraphs={[]} actions={[{ label: text(i18n, 'backToLogin'), href: url.loginUrl, variant: 'link' }]} />}
    >
      <PageText>{text(i18n, realm.duplicateEmailsAllowed ? 'emailInstructionUsername' : 'emailInstruction')}</PageText>
      <LoginForm
        formAction={url.loginAction}
        identifier={identifierOf({ loginWithEmailAllowed: realm.loginWithEmailAllowed, registrationEmailAsUsername: false }, false)}
        password={false}
        defaultUsername={auth?.attemptedUsername ?? ''}
        {...(error ? { errors: { username: error } } : {})}
        labels={{ ...loginLabels(i18n), submit: text(i18n, 'doSubmit') }}
      />
    </Frame>
  );
}
