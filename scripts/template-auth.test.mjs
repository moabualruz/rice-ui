import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { compileFunction } from 'node:vm';
import { JSDOM } from 'jsdom';
import { act, createElement, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const { oidc } = JSON.parse(read('../templates/tauri-shell/product.config.json'));
const product = { ...oidc, scheme: 'app', serverUrl: oidc.issuer };
globalThis.window = new JSDOM().window;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Run the copied sources with local browser, storage and UI ports.
function load(path, ports) {
  const compilerOptions = { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX };
  const { outputText } = ts.transpileModule(read(path), { compilerOptions, fileName: path });
  const exports = {};
  compileFunction(outputText, ['exports', 'require'], { filename: path })(exports, (name) => ports[name] ?? require(name));
  return exports;
}

const { createSession, createMemoryTokenStore } = load('../packages/core/src/session.ts', {});
async function mount(t, directory, screen) {
  const browser = Promise.withResolvers();
  const opened = Promise.withResolvers();
  let save = Promise.withResolvers();
  const redirect = 'app:/callback';
  const prompt = () => {
    opened.resolve();
    return state.refuse ? Promise.reject(new Error('refused')) : browser.promise;
  };
  const state = { reads: 0 };
  const ui = {
    defaultUserProfileFormLabels: { submitting: 'Saving' },
    useTheme: () => ({}),
    AuthLayout: ({ children, message }) => {
      state.message = message?.text;
      return children;
    },
    AuthNotice: ({ actions }) => {
      for (const { testID, onPress } of actions ?? []) state[testID] = onPress;
      return null;
    },
    UserProfileForm: ({ values, onSubmit, onChange }) => {
      state.edit = () => onChange({ name: ['edited'] });
      state.value = values.name[0];
      state.submit = () => onSubmit({ attributes: values });
      return null;
    },
    LoginForm: ({ onSubmit }) => {
      state.login = onSubmit;
      return null;
    },
    IdentityProviderList: () => null,
  };
  const ports = {
    '@moabualruz/rice-ui-core': {
      createSession,
      createExpoTokenStore: createMemoryTokenStore,
      createTauriTokenStore: createMemoryTokenStore,
      useSessionSnapshot: (session) => useSyncExternalStore(session.subscribe, session.getSnapshot),
    },
    '@moabualruz/rice-ui-core/auth': {
      AccountError: class extends Error {},
      keycloakRequest: () => ({ authorizationEndpoint: oidc.authorizationEndpoint, extraParams: {} }),
      withAuthorizationEndpoint: (provider) => provider,
      useRealmSettings: () => ({ settings: { accountUrl: oidc.issuer } }),
      signInEntryView: () => ({ locales: [] }),
      createAccountClient: () => ({ getProfile: async () => ({ values: { name: [String(++state.reads)] } }), updateProfile: () => save.promise }),
    },
    '@moabualruz/rice-ui-core/oidc': {
      discoverOidc: async () => ({ authorization_endpoint: oidc.authorizationEndpoint, token_endpoint: oidc.tokenEndpoint }),
      createPkce: async () => ({}),
      buildAuthorizeUrl: () => oidc.authorizationEndpoint,
      exchangeCode: async () => ({ accessToken: 'next' }),
    },
    '@moabualruz/rice-ui-web': ui,
    '@moabualruz/rice-ui-native': ui,
    './product': { requireConnection: () => product, boundedFetch: () => assert.fail },
    '../product.config.json': { default: product },
    '@tauri-apps/api/core': { invoke: prompt },
    'react-native': {},
    'expo-constants': { default: { expoConfig: { extra: { product } } } },
    'expo-web-browser': { maybeCompleteAuthSession() {} },
    'expo-crypto': { randomUUID: () => 'nonce' },
    'expo-secure-store': {},
    'expo-auth-session': {
      fetchDiscoveryAsync: async () => ({ ...oidc, discoveryDocument: oidc }),
      makeRedirectUri: () => redirect,
      ResponseType: {},
      CodeChallengeMethod: {},
      AuthRequest: class {
        codeVerifier = 'test';
        state = 'ready';
        async makeAuthUrlAsync() {}
        promptAsync = prompt;
      },
      exchangeCodeAsync: async () => ({ accessToken: 'next', idToken: 'id', tokenType: 'bearer', expiresIn: 60 }),
    },
    'jwt-decode': { jwtDecode: () => ({ nonce: 'nonce', iss: oidc.issuer, aud: oidc.clientId, exp: Date.now() / 1000 + 60, iat: Date.now() / 1000 }) },
  };
  const auth = load(`../templates/${directory}/auth.ts`, ports);
  await auth.sessionReady;
  await auth.session.authenticate('initial');
  const Screen = load(`../templates/${directory}/${screen}.tsx`, { ...ports, './auth': auth })[screen];
  const root = createRoot(window.document.createElement('div'));
  t.after(async () => {
    await act(() => root.unmount());
    await auth.signOut();
  });
  await act(async () => root.render(createElement(Screen)));
  assert.equal(state.value, '1');
  return {
    state,
    session: auth.session,
    start: () =>
      act(async () => {
        state['change-password']();
        await opened.promise;
      }),
    finish: () => act(async () => browser.resolve({ type: 'success', params: { code: 'test', state: 'ready' }, url: redirect })),
    logout: () => act(async () => state['sign-out']()),
    saved: (failure) =>
      act(async () => {
        if (failure) save.reject(new Error('unavailable'));
        else save.resolve();
        save = Promise.withResolvers();
      }),
  };
}

test('AuthScreen replaces sign-in success on expiry', async (t) => {
  const app = await mount(t, 'expo-app', 'AuthScreen');
  await app.logout();
  await act(async () => app.state.login());
  await app.finish();
  assert.equal(app.state.message, 'Signed in.');
  await act(async () => app.session.invalidate('expired'));
  assert.equal(app.state.message, 'Your session expired. Sign in again.');
  app.state.refuse = true;
  await act(async () => app.state.login());
  assert.match(app.state.message, /^Sign-in failed/);
});

for (const [directory, screen] of [
  ['tauri-shell/src', 'App'],
  ['expo-app', 'AuthScreen'],
]) {
  test(`${screen} clears saved feedback on edit and distinguishes each save attempt`, async (t) => {
    const app = await mount(t, directory, screen);
    for (const failure of [false, false, true, true]) {
      await act(async () => app.state.submit());
      assert.equal(app.state.message, 'Saving');
      await app.saved(failure);
      assert.match(app.state.message, failure ? /not saved/ : /Profile saved/);
      if (!failure) {
        await act(async () => app.state.edit());
        assert.equal(app.state.message, undefined);
      }
    }
    await act(async () => app.state.submit());
    await act(async () => app.state.edit());
    await app.saved();
    assert.equal(app.state.message, undefined);
  });

  test(`${screen} ignores an account action after sign-out`, async (t) => {
    const app = await mount(t, directory, screen);
    await app.start();
    await app.logout();
    const message = app.state.message;
    await app.finish();
    assert.equal(app.session.getSnapshot().state, 'anonymous');
    assert.equal(app.state.message, message);
  });

  test(`${screen} reloads the profile on session replacement`, async (t) => {
    const app = await mount(t, directory, screen);
    await app.start();
    await app.finish();
    assert.equal(app.state.value, '2');
  });

  test(`${screen} ignores a profile save after sign-out`, async (t) => {
    const app = await mount(t, directory, screen);
    await act(async () => app.state.submit());
    await app.logout();
    const message = app.state.message;
    await app.saved();
    assert.equal(app.state.message, message);
  });
}
