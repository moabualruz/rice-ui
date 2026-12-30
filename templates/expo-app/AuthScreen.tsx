import { useSessionSnapshot } from '@moabualruz/rice-ui-core';
import { AccountError, type AccountProfile, type AuthRealmSettings, createAccountClient, keycloakText, signInEntryView, useRealmSettings } from '@moabualruz/rice-ui-core/auth';
import type { AuthMessage } from '@moabualruz/rice-ui-core/contracts';
import { AuthLayout, AuthNotice, defaultUserProfileFormLabels, IdentityProviderList, LocaleSwitcher, LoginForm, UserProfileForm, useTheme } from '@moabualruz/rice-ui-native';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Text, View } from 'react-native';
import { authFetch, type KeycloakIntent, product, session, sessionReady, signIn, signOut, trustedAccountUrl } from './auth';

// The embedded screens of docs/auth.md: the sign-in entry built from the realm settings, the profile on the Account
// REST API and sign-out. Every button that needs a credential opens Keycloak in the system browser through signIn.
// Messages are plain words; a failure names its code, never a response body or a token.

const realmOptions = { issuer: product.issuer, fetch: authFetch, ...(product.loginSettingsUrl ? { loginSettings: product.loginSettingsUrl } : {}) };

function codeOf(error: unknown, fallback: string): string {
  return error instanceof AccountError ? error.code : error instanceof Error && /^[a-z][a-z0-9-]*$/.test(error.message) ? error.message : fallback;
}

export function AuthScreen({ header }: { header?: ReactNode }) {
  const theme = useTheme();
  const snapshot = useSessionSnapshot(session);
  const realm = useRealmSettings(realmOptions);
  const logoutGeneration = useRef(0);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<AuthMessage>({ tone: 'info', text: 'Preparing secure session.' });
  const [locale, setLocale] = useState<string | undefined>(undefined);
  useEffect(() => {
    let active = true;
    void sessionReady.then(
      () => {
        if (active) {
          setReady(true);
          setMessage({ tone: 'info', text: '' });
        }
      },
      () => {
        if (active) setMessage({ tone: 'error', text: 'Secure storage is unavailable (session-storage). Restart the app to retry.' });
      },
    );
    return () => {
      active = false;
    };
  }, []);

  // What was said before the session ended is over; a failed new sign-in still has its own message.
  useEffect(() => {
    if (snapshot.state === 'expired') setMessage({ tone: 'info', text: '' });
  }, [snapshot.state]);

  const view = realm.settings ? signInEntryView(realm.settings) : null;
  const currentLocale = locale ?? realm.settings?.locales?.defaultTag ?? view?.locales[0]?.tag;
  const authenticated = snapshot.state === 'authenticated';

  async function run(intent: KeycloakIntent) {
    const generation = logoutGeneration.current;
    setBusy(true);
    try {
      const done = await signIn(intent, currentLocale);
      if (generation !== logoutGeneration.current) return;
      if (intent.kind === 'action') setMessage(done ? { tone: 'success', text: 'Your password was changed.' } : { tone: 'info', text: 'Password change cancelled.' });
      else setMessage(done ? { tone: 'success', text: 'Signed in.' } : { tone: 'info', text: 'Sign-in cancelled.' });
    } catch (error) {
      if (generation !== logoutGeneration.current) return;
      setMessage({ tone: 'error', text: `Sign-in failed (${codeOf(error, 'auth-sign-in')}). Check your product configuration and try again.` });
    } finally {
      if (generation === logoutGeneration.current) setBusy(false);
    }
  }

  async function logout() {
    logoutGeneration.current++;
    setBusy(true);
    try {
      await signOut();
      setMessage({ tone: 'info', text: 'Signed out on this device.' });
    } catch {
      setMessage({ tone: 'error', text: 'Secure storage could not be cleared (session-storage). Restart the app before signing in.' });
      setReady(false);
    } finally {
      setBusy(false);
    }
  }

  // A realm that could not be read still signs in: the hosted page offers every part this screen hides.
  const realmNotice: AuthMessage | null = realm.loading
    ? { tone: 'info', text: 'Loading sign-in options.' }
    : realm.error
      ? { tone: 'warning', text: `Sign-in options are unavailable (${realm.error}). Sign in still opens your identity provider.` }
      : null;
  const expired: AuthMessage | null = snapshot.state === 'expired' ? { tone: 'warning', text: 'Your session expired. Sign in again.' } : null;
  const shown = message.text ? message : (expired ?? realmNotice ?? undefined);

  return (
    <AuthLayout
      title={authenticated ? 'Your profile' : (view?.title ?? 'Sign in')}
      realmName={authenticated ? view?.title : undefined}
      message={shown}
      header={
        <View style={{ gap: theme.sp4 }}>
          {header}
          <Text testID="session-state" style={{ color: theme.fg2 }}>{`Session: ${snapshot.state}`}</Text>
          {!authenticated && view && currentLocale ? <LocaleSwitcher locales={view.locales} current={currentLocale} onSelect={setLocale} /> : null}
        </View>
      }
      footer={
        !authenticated && view?.register ? (
          <AuthNotice paragraphs={['New here?']} actions={[{ label: 'Create an account', variant: 'link', testID: 'register', onPress: () => void run({ kind: 'register' }) }]} />
        ) : undefined
      }
    >
      {authenticated ? (
        <Profile
          key={snapshot.epoch}
          epoch={snapshot.epoch}
          settings={realm.settings}
          locale={currentLocale}
          busy={busy}
          notify={setMessage}
          onChangePassword={() => void run({ kind: 'action', action: 'UPDATE_PASSWORD' })}
          onSignOut={() => void logout()}
        />
      ) : (
        <>
          <LoginForm
            identifier="none"
            password={false}
            isPending={busy || !ready}
            onSubmit={() => void run({ kind: 'sign-in' })}
            {...(view?.resetPassword ? { resetPassword: { label: 'Forgot password?', testID: 'reset-password', onPress: () => void run({ kind: 'reset-password' }) } } : {})}
          />
          <IdentityProviderList
            providers={(view?.identityProviders ?? []).map((provider) => ({ alias: provider.alias, displayName: keycloakText(provider.displayName) || provider.alias }))}
            isDisabled={busy || !ready}
            onSelect={(alias) => void run({ kind: 'identity-provider', alias })}
          />
        </>
      )}
    </AuthLayout>
  );
}

function Profile(props: {
  epoch: number;
  settings: AuthRealmSettings | null;
  locale?: string;
  busy: boolean;
  notify: (message: AuthMessage) => void;
  onChangePassword: () => void;
  onSignOut: () => void;
}) {
  const { notify } = props;
  const accountUrl = trustedAccountUrl(props.settings?.accountUrl);
  const client = useMemo(() => {
    if (!accountUrl) return null;
    try {
      return createAccountClient({ accountUrl, getToken: () => session.getToken(), fetch: authFetch, ...(props.locale ? { locale: props.locale } : {}) });
    } catch {
      return null;
    }
  }, [accountUrl, props.locale]);
  const [profile, setProfile] = useState<AccountProfile | null>(null);
  const [values, setValues] = useState<Record<string, string[]>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string | null>(client ? null : 'account-unavailable');
  const [saving, setSaving] = useState(false);
  const submitted = useRef(false);

  useEffect(() => {
    if (!client) {
      setProblem('account-unavailable');
      return;
    }
    let active = true;
    setProblem(null);
    client.getProfile().then(
      (loaded) => {
        if (!active) return;
        setProfile(loaded);
        setValues(loaded.values);
      },
      (error: unknown) => {
        if (active) setProblem(codeOf(error, 'account-unavailable'));
      },
    );
    return () => {
      active = false;
    };
  }, [client]);

  async function save(attributes: Record<string, string[]>) {
    if (!client || props.epoch !== session.getSnapshot().epoch) return;
    setSaving(true);
    submitted.current = true;
    notify({ tone: 'info', text: defaultUserProfileFormLabels.submitting });
    setErrors({});
    try {
      await client.updateProfile(attributes);
      if (!submitted.current || props.epoch !== session.getSnapshot().epoch) return;
      notify({ tone: 'success', text: 'Profile saved.' });
    } catch (error) {
      if (!submitted.current || props.epoch !== session.getSnapshot().epoch) return;
      const code = codeOf(error, 'account-unavailable');
      const fieldErrors = error instanceof AccountError ? error.fieldErrors : [];
      setErrors(Object.fromEntries(fieldErrors.filter((item) => item.field).map((item) => [item.field, `Not accepted (${item.messageKey}).`])));
      const general = fieldErrors.filter((item) => !item.field).map((item) => item.messageKey);
      notify({ tone: 'error', text: `The profile was not saved (${[code, ...general].join(', ')}).` });
    } finally {
      if (props.epoch === session.getSnapshot().epoch) setSaving(false);
    }
  }

  const actions = [
    { label: 'Change password', testID: 'change-password', onPress: props.onChangePassword },
    { label: 'Sign out', testID: 'sign-out', onPress: props.onSignOut },
  ];
  return (
    <>
      {profile ? (
        <UserProfileForm
          fields={profile.fields}
          values={values}
          onChange={(next) => {
            setValues(next);
            if (submitted.current) {
              submitted.current = false;
              setErrors({});
              notify({ tone: 'info', text: '' });
            }
          }}
          errors={errors}
          isPending={saving || props.busy}
          onSubmit={(submitted) => void save(submitted.attributes)}
          testID="profile-form"
        />
      ) : (
        <AuthNotice tone={problem ? 'warning' : 'info'} paragraphs={[problem ? `Your profile is unavailable (${problem}).` : 'Loading your profile.']} testID="profile-status" />
      )}
      <AuthNotice paragraphs={[]} actions={actions} testID="account-actions" />
    </>
  );
}
