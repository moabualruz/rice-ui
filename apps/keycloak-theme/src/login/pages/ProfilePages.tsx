import { keycloakText } from '@moabualruz/rice-ui-core/auth';
import { AuthNotice, PageText, UserProfileForm } from '@moabualruz/rice-ui-web';
import { cancelAction, checkboxField, logoutOtherSessions, passwordPolicy, profileErrors, profileFields, profileLabels, text } from '../adapt';
import { Frame } from '../Frame';
import type { I18n } from '../i18n';
import type { KcContext } from '../KcContext';

// register, login-update-profile, idp-review-user-profile and update-email: the declarative user profile as a form.

type PageOf<P extends KcContext['pageId']> = { kcContext: Extract<KcContext, { pageId: P }>; i18n: I18n };

export function Register({ kcContext, i18n }: PageOf<'register.ftl'>) {
  const { url, termsAcceptanceRequired } = kcContext;
  const profile = profileFields(kcContext, i18n);
  const fields = termsAcceptanceRequired ? [...profile, checkboxField('termsAccepted', text(i18n, 'acceptTerms'), { required: true })] : profile;
  const values = Object.fromEntries(fields.map((field) => [field.name, field.values]));
  return (
    <Frame
      kcContext={kcContext}
      i18n={i18n}
      title={text(i18n, 'registerTitle')}
      footer={<AuthNotice paragraphs={[]} actions={[{ label: text(i18n, 'backToLogin'), href: url.loginUrl, variant: 'link' }]} />}
    >
      {termsAcceptanceRequired ? (
        <>
          <PageText>{text(i18n, 'termsTitle')}</PageText>
          <PageText>{keycloakText(i18n.advancedMsgStr('termsText'))}</PageText>
        </>
      ) : null}
      <UserProfileForm
        formAction={url.registrationAction}
        fields={fields}
        errors={profileErrors(kcContext, fields)}
        password={{ policy: passwordPolicy(kcContext), confirm: true }}
        identity={{ username: values.username?.[0], email: values.email?.[0] }}
        labels={profileLabels(i18n, text(i18n, 'doRegister'))}
      />
    </Frame>
  );
}

export function LoginUpdateProfile({ kcContext, i18n }: PageOf<'login-update-profile.ftl'>) {
  const fields = profileFields(kcContext, i18n);
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'loginProfileTitle')}>
      <UserProfileForm
        formAction={kcContext.url.loginAction}
        fields={fields}
        errors={profileErrors(kcContext, fields)}
        actions={cancelAction(kcContext, i18n)}
        labels={profileLabels(i18n, text(i18n, 'doSubmit'))}
      />
    </Frame>
  );
}

export function IdpReviewUserProfile({ kcContext, i18n }: PageOf<'idp-review-user-profile.ftl'>) {
  const fields = profileFields(kcContext, i18n);
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'loginIdpReviewProfileTitle')}>
      <UserProfileForm formAction={kcContext.url.loginAction} fields={fields} errors={profileErrors(kcContext, fields)} labels={profileLabels(i18n, text(i18n, 'doSubmit'))} />
    </Frame>
  );
}

export function UpdateEmail({ kcContext, i18n }: PageOf<'update-email.ftl'>) {
  const fields = [
    ...profileFields(kcContext, i18n),
    checkboxField('logout-sessions', text(i18n, 'logoutOtherSessions'), { checked: logoutOtherSessions(kcContext) === 'checked' }),
  ];
  return (
    <Frame kcContext={kcContext} i18n={i18n} title={text(i18n, 'updateEmailTitle')}>
      <UserProfileForm
        formAction={kcContext.url.loginAction}
        fields={fields}
        errors={profileErrors(kcContext, fields)}
        actions={cancelAction(kcContext, i18n)}
        labels={profileLabels(i18n, text(i18n, 'doSubmit'))}
      />
    </Frame>
  );
}
