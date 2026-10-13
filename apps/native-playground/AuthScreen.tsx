import { ApiError, createExpoTokenStore, createProductClient, createSession, unwrap } from '@moabualruz/rice-ui-core';
import { Button, useTheme } from '@moabualruz/rice-ui-native';
import * as AuthSession from 'expo-auth-session';
import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as WebBrowser from 'expo-web-browser';
import { jwtDecode } from 'jwt-decode';
import { useState } from 'react';
import { Platform, ScrollView, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

WebBrowser.maybeCompleteAuthSession();
const issuer = `http://${Platform.OS === 'android' ? '10.0.2.2' : 'localhost'}:18789`;
interface Paths {
  '/api/me': { get: { responses: { 200: { content: { 'application/json': { authenticated: boolean } } } } } };
  '/api/deny': { get: { responses: { 403: { content: { 'application/json': unknown } } } } };
}

export function AuthScreen() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [status, setStatus] = useState('idle');
  const [phase, setPhase] = useState('ready');
  const [report, setReport] = useState('');
  async function run() {
    setStatus('running');
    setPhase('storage');
    const results = {
      secureStore: false,
      pkce: false,
      nonce: false,
      state: false,
      bearer: false,
      denied: false,
      rawError: false,
      safeMessage: false,
      cleared: false,
      noTokenUrl: false,
      ok: false,
    };
    const account = `public-proof-${Crypto.randomUUID()}`;
    const store = createExpoTokenStore(SecureStore, account);
    try {
      await store.set('public-secure-store-fixture');
      results.secureStore = (await createExpoTokenStore(SecureStore, account).get()) === 'public-secure-store-fixture';
      setPhase('browser');
      const discovery = await AuthSession.fetchDiscoveryAsync(issuer);
      const redirectUri = AuthSession.makeRedirectUri({ scheme: 'riceuiproof', path: 'callback' });
      const nonce = Crypto.randomUUID();
      const request = new AuthSession.AuthRequest({
        clientId: 'public-native-client',
        responseType: AuthSession.ResponseType.Code,
        redirectUri,
        scopes: ['openid', 'profile'],
        usePKCE: true,
        codeChallengeMethod: AuthSession.CodeChallengeMethod.S256,
        extraParams: { nonce },
      });
      const authorizationUrl = await request.makeAuthUrlAsync(discovery);
      const response = await request.promptAsync(discovery);
      setPhase(
        response.type === 'error' && response.error?.code === 'state_mismatch' ? `callback-state-${response.params.state ? 'present' : 'absent'}` : `callback-${response.type}`,
      );
      if (response.type !== 'success' || !request.codeVerifier || !response.params.code || response.params.state !== request.state) throw new Error('auth-proof-callback');
      setPhase('callback-url');
      const callback = new URL(response.url);
      const expected = new URL(redirectUri);
      if (callback.protocol !== expected.protocol || callback.host !== expected.host || callback.pathname !== expected.pathname || callback.hash)
        throw new Error('auth-proof-callback');
      results.state = true;
      setPhase('exchange');
      const token = await AuthSession.exchangeCodeAsync(
        { clientId: 'public-native-client', code: response.params.code, redirectUri, extraParams: { code_verifier: request.codeVerifier } },
        discovery,
      );
      if (!token.idToken) throw new Error('auth-proof-id-token');
      const claims = jwtDecode<{ nonce: string; iss: string; aud: string }>(token.idToken);
      results.nonce = claims.nonce === nonce && claims.iss === issuer && claims.aud === 'public-native-client';
      if (!results.nonce) throw new Error('auth-proof-nonce');
      results.pkce = token.accessToken === 'public-native-access';
      results.noTokenUrl = [authorizationUrl, response.url].every(
        (url) => !url.includes(token.accessToken) && !url.includes(token.refreshToken ?? 'public-native-refresh') && !url.includes(request.codeVerifier ?? ''),
      );
      const session = createSession({ store });
      await session.authenticate(token.accessToken);
      const api = createProductClient<Paths>({ baseUrl: issuer, session });
      const me = await api.GET('/api/me');
      results.bearer = me.data?.authenticated === true;
      setPhase('denial');
      const denial = await api.GET('/api/deny');
      results.denied = denial.response.status === 403 && session.getSnapshot().state === 'denied';
      results.cleared = (await store.get()) === null;
      try {
        unwrap(denial);
      } catch (error) {
        results.rawError = error instanceof ApiError && JSON.stringify(error.body) === JSON.stringify(session.getSnapshot().failure?.body);
        results.safeMessage = error instanceof ApiError && !error.message.includes(token.accessToken);
      }
    } catch {
      // Report only fixed phase names and booleans, never provider/native error text or credentials.
    } finally {
      try {
        await store.clear();
        if ((await store.get()) !== null) results.cleared = false;
      } catch {
        results.cleared = false;
      }
    }
    results.ok = Object.entries(results).every(([key, value]) => key === 'ok' || value);
    setReport(JSON.stringify(results));
    setStatus(results.ok ? 'passed' : 'failed');
    await fetch(`${issuer}/report`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ platform: Platform.OS, ...results }) }).catch(
      () => undefined,
    );
  }
  return (
    <ScrollView
      contentContainerStyle={{ padding: theme.sp6, paddingTop: insets.top + theme.sp6, paddingBottom: insets.bottom + theme.sp6, gap: theme.sp4 }}
      style={{ backgroundColor: theme.bg }}
    >
      <Text role="heading" style={{ color: theme.fg, fontSize: theme.fs5 }}>
        Public auth proof
      </Text>
      <Button disabled={status === 'running'} onPress={() => void run()}>
        Run public auth proof
      </Button>
      <Text testID="auth-status" style={{ color: theme.fg }}>{`Auth proof ${status}`}</Text>
      <Text testID="auth-phase" style={{ color: theme.fg }}>{`phase ${phase}`}</Text>
      <Text testID="auth-report" style={{ color: theme.fg }}>
        {report}
      </Text>
    </ScrollView>
  );
}
