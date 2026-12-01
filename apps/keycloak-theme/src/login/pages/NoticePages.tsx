import { keycloakText } from '@moabualruz/rice-ui-core/auth';
import type { AuthAction } from '@moabualruz/rice-ui-core/contracts';
import { AuthNotice, CopyButton } from '@moabualruz/rice-ui-web';
import { useEffect, useRef } from 'react';
import { realmName, text } from '../adapt';
import { Frame } from '../Frame';
import type { I18n } from '../i18n';
import type { KcContext } from '../KcContext';

// info, error, terms, verify email, page expired, logout confirm, the identity provider link pages, delete credential and
// account, code, OAuth grant, select organization, SAML post form and front-channel logout: text with actions.

type PageOf<P extends KcContext['pageId']> = { kcContext: Extract<KcContext, { pageId: P }>; i18n: I18n };

const link = (label: string, href: string | undefined, variant: AuthAction['variant'] = 'link'): AuthAction[] => (href ? [{ label, href, variant }] : []);

export function Info({ kcContext, i18n }: PageOf<'info.ftl'>) {
  const { messageHeader, message, requiredActions, skipLink, pageRedirectUri, actionUri, client } = kcContext;
  const back = skipLink
    ? []
    : pageRedirectUri
      ? link(text(i18n, 'backToApplication'), pageRedirectUri, 'primary')
      : actionUri
        ? link(text(i18n, 'proceedWithAction'), actionUri, 'primary')
        : link(text(i18n, 'backToApplication'), client.baseUrl, 'primary');
  return (
    <Frame
      kcContext={kcContext}
      i18n={i18n}
      title={(messageHeader ? text(i18n, messageHeader) : keycloakText(message.summary)) || text(i18n, 'loginTitle', realmName(kcContext))}
      showMessage={false}
    >
      <AuthNotice
        tone={message.type}
        paragraphs={[keycloakText(message.summary)]}
        items={(requiredActions ?? []).map((action) => text(i18n, `requiredAction.${action}`))}
        actions={back}
      />
    </Frame>
  );
}

export function ErrorPage({ kcContext, i18n }: PageOf<'error.ftl'>) {
  const { message, client, skipLink } = kcContext;
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'errorTitle')} showMessage={false}>
      <AuthNotice tone="error" paragraphs={[keycloakText(message.summary)]} actions={skipLink ? [] : link(text(i18n, 'backToApplication'), client?.baseUrl, 'primary')} />
    </Frame>
  );
}

export function Terms({ kcContext, i18n }: PageOf<'terms.ftl'>) {
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'termsTitle')}>
      <AuthNotice
        paragraphs={[keycloakText(i18n.advancedMsgStr('termsText'))]}
        formAction={kcContext.url.loginAction}
        actions={[
          { label: text(i18n, 'doAccept'), name: 'accept', value: 'true', variant: 'primary' },
          { label: text(i18n, 'doDecline'), name: 'cancel', value: 'true', variant: 'secondary' },
        ]}
      />
    </Frame>
  );
}

export function LoginVerifyEmail({ kcContext, i18n }: PageOf<'login-verify-email.ftl'>) {
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'emailVerifyTitle')}>
      <AuthNotice
        paragraphs={[text(i18n, 'emailVerifyInstruction1', kcContext.user?.email ?? ''), text(i18n, 'emailVerifyInstruction2')]}
        actions={link(`${text(i18n, 'doClickHere')} ${text(i18n, 'emailVerifyInstruction3')}`, kcContext.url.loginAction)}
      />
    </Frame>
  );
}

export function LoginPageExpired({ kcContext, i18n }: PageOf<'login-page-expired.ftl'>) {
  const { url } = kcContext;
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'pageExpiredTitle')}>
      <AuthNotice
        paragraphs={[text(i18n, 'pageExpiredMsg1'), text(i18n, 'pageExpiredMsg2')]}
        actions={[
          ...link(text(i18n, 'doClickHere'), url.loginRestartFlowUrl, 'primary'),
          ...link(`${text(i18n, 'pageExpiredMsg2')} ${text(i18n, 'doClickHere')}`, url.loginAction, 'secondary'),
        ]}
      />
    </Frame>
  );
}

export function LogoutConfirm({ kcContext, i18n }: PageOf<'logout-confirm.ftl'>) {
  const { url, client, logoutConfirm } = kcContext;
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'logoutConfirmTitle')}>
      <AuthNotice
        paragraphs={[text(i18n, 'logoutConfirmHeader')]}
        formAction={url.logoutConfirmAction}
        hiddenFields={{ session_code: logoutConfirm.code }}
        actions={[
          { label: text(i18n, 'doLogout'), name: 'confirmLogout', value: text(i18n, 'doLogout'), variant: 'primary' },
          ...(logoutConfirm.skipLink ? [] : link(text(i18n, 'backToApplication'), client.baseUrl)),
        ]}
      />
    </Frame>
  );
}

export function LoginIdpLinkConfirm({ kcContext, i18n }: PageOf<'login-idp-link-confirm.ftl'>) {
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'confirmLinkIdpTitle')}>
      <AuthNotice
        paragraphs={[]}
        formAction={kcContext.url.loginAction}
        actions={[
          { label: text(i18n, 'confirmLinkIdpReviewProfile'), name: 'submitAction', value: 'updateProfile', variant: 'secondary' },
          { label: text(i18n, 'confirmLinkIdpContinue', kcContext.idpAlias), name: 'submitAction', value: 'linkAccount', variant: 'primary' },
        ]}
      />
    </Frame>
  );
}

export function LoginIdpLinkConfirmOverride({ kcContext, i18n }: PageOf<'login-idp-link-confirm-override.ftl'>) {
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'confirmOverrideIdpTitle')}>
      <AuthNotice
        paragraphs={[text(i18n, 'pageExpiredMsg1')]}
        formAction={kcContext.url.loginAction}
        actions={[
          ...link(text(i18n, 'doClickHere'), kcContext.url.loginRestartFlowUrl),
          { label: text(i18n, 'confirmOverrideIdpContinue', kcContext.idpDisplayName), name: 'submitAction', value: 'confirmOverride', variant: 'primary' },
        ]}
      />
    </Frame>
  );
}

export function LoginIdpLinkEmail({ kcContext, i18n }: PageOf<'login-idp-link-email.ftl'>) {
  const { idpAlias, brokerContext, url } = kcContext;
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'emailLinkIdpTitle', idpAlias)}>
      <AuthNotice
        paragraphs={[
          text(i18n, 'emailLinkIdp1', idpAlias, brokerContext.username, realmName(kcContext)),
          `${text(i18n, 'emailLinkIdp2')} ${text(i18n, 'emailLinkIdp3')}`,
          `${text(i18n, 'emailLinkIdp4')} ${text(i18n, 'emailLinkIdp5')}`,
        ]}
        actions={link(text(i18n, 'doClickHere'), url.loginAction, 'primary')}
      />
    </Frame>
  );
}

export function LinkIdpAction({ kcContext, i18n }: PageOf<'link-idp-action.ftl'>) {
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'linkIdpActionTitle', kcContext.idpDisplayName)}>
      <AuthNotice
        paragraphs={[text(i18n, 'linkIdpActionMessage', kcContext.idpDisplayName)]}
        formAction={kcContext.url.loginAction}
        actions={[
          { label: text(i18n, 'doContinue'), name: 'continue', value: 'true', variant: 'primary' },
          { label: text(i18n, 'doCancel'), name: 'cancel-aia', value: 'true', variant: 'secondary' },
        ]}
      />
    </Frame>
  );
}

export function DeleteCredential({ kcContext, i18n }: PageOf<'delete-credential.ftl'>) {
  const label = keycloakText(kcContext.credentialLabel);
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'deleteCredentialTitle', label)}>
      <AuthNotice
        tone="warning"
        paragraphs={[text(i18n, 'deleteCredentialMessage', label)]}
        formAction={kcContext.url.loginAction}
        actions={[
          { label: text(i18n, 'doConfirmDelete'), name: 'accept', value: 'true', variant: 'primary' },
          { label: text(i18n, 'doCancel'), name: 'cancel-aia', value: 'true', variant: 'secondary' },
        ]}
      />
    </Frame>
  );
}

export function DeleteAccountConfirm({ kcContext, i18n }: PageOf<'delete-account-confirm.ftl'>) {
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'deleteAccountConfirm')}>
      <AuthNotice
        tone="warning"
        paragraphs={[text(i18n, 'irreversibleAction'), text(i18n, 'deletingImplies'), text(i18n, 'finalDeletionConfirmation')]}
        items={[text(i18n, 'loggingOutImmediately'), text(i18n, 'errasingData')]}
        formAction={kcContext.url.loginAction}
        actions={[
          { label: text(i18n, 'doConfirmDelete'), name: 'confirm', value: 'true', variant: 'primary' },
          ...(kcContext.triggered_from_aia ? [{ label: text(i18n, 'doCancel'), name: 'cancel-aia', value: 'true', variant: 'secondary' as const }] : []),
        ]}
      />
    </Frame>
  );
}

export function Code({ kcContext, i18n }: PageOf<'code.ftl'>) {
  const { code } = kcContext;
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={code.success ? text(i18n, 'codeSuccessTitle') : text(i18n, 'codeErrorTitle', code.error ?? '')}>
      {code.success && code.code ? (
        <AuthNotice paragraphs={[text(i18n, 'copyCodeInstruction'), code.code]}>
          <CopyButton value={code.code} />
        </AuthNotice>
      ) : (
        <AuthNotice tone="error" paragraphs={[keycloakText(code.error)]} />
      )}
    </Frame>
  );
}

export function LoginOauthGrant({ kcContext, i18n }: PageOf<'login-oauth-grant.ftl'>) {
  const { oauth, url, client } = kcContext;
  const clientName = keycloakText(client.name ? i18n.advancedMsgStr(client.name) : client.clientId);
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'oauthGrantTitle', clientName)}>
      <AuthNotice
        paragraphs={[text(i18n, 'oauthGrantRequest')]}
        items={oauth.clientScopesRequested.map(
          (scope) => `${text(i18n, scope.consentScreenText)}${scope.dynamicScopeParameter ? `: ${keycloakText(scope.dynamicScopeParameter)}` : ''}`,
        )}
        formAction={url.oauthAction}
        hiddenFields={{ code: oauth.code }}
        actions={[
          { label: text(i18n, 'doYes'), name: 'accept', value: 'true', variant: 'primary' },
          { label: text(i18n, 'doNo'), name: 'cancel', value: 'true', variant: 'secondary' },
        ]}
      />
    </Frame>
  );
}

export function SelectOrganization({ kcContext, i18n }: PageOf<'select-organization.ftl'>) {
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'organization.select')}>
      <AuthNotice
        paragraphs={[]}
        formAction={kcContext.url.loginAction}
        actions={kcContext.user.organizations.map(({ alias, name }) => ({ label: keycloakText(name ?? alias), name: 'kc.org', value: alias, variant: 'secondary' as const }))}
      />
    </Frame>
  );
}

export function SamlPostForm({ kcContext, i18n }: PageOf<'saml-post-form.ftl'>) {
  const { samlPost } = kcContext;
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    form.current?.submit();
  }, []);
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'saml.post-form.title')}>
      <AuthNotice paragraphs={[text(i18n, 'saml.post-form.message')]} />
      <form ref={form} name="saml-post-binding" method="post" action={samlPost.url} hidden>
        {samlPost.SAMLRequest ? <input type="hidden" name="SAMLRequest" value={samlPost.SAMLRequest} /> : null}
        {samlPost.SAMLResponse ? <input type="hidden" name="SAMLResponse" value={samlPost.SAMLResponse} /> : null}
        {samlPost.relayState ? <input type="hidden" name="RelayState" value={samlPost.relayState} /> : null}
      </form>
    </Frame>
  );
}

export function FrontchannelLogout({ kcContext, i18n }: PageOf<'frontchannel-logout.ftl'>) {
  const { logout } = kcContext;
  useEffect(() => {
    if (!logout.logoutRedirectUri) return;
    const timer = setTimeout(() => window.location.assign(String(logout.logoutRedirectUri)), 1500);
    return () => clearTimeout(timer);
  }, [logout.logoutRedirectUri]);
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'frontchannel-logout.title')}>
      <AuthNotice
        paragraphs={[text(i18n, 'frontchannel-logout.message')]}
        items={logout.clients.map((c) => keycloakText(c.name))}
        actions={link(text(i18n, 'doContinue'), logout.logoutRedirectUri, 'primary')}
      />
      {logout.clients.map((c) => (
        <iframe key={c.frontChannelLogoutUrl} src={c.frontChannelLogoutUrl} title={keycloakText(c.name)} hidden />
      ))}
    </Frame>
  );
}
