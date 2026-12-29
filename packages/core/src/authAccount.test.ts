// biome-ignore-all lint/suspicious/noTemplateCurlyInString: Keycloak message references are the literal text ${key}
import { describe, expect, test, vi } from 'vitest';
import { AccountError, createAccountClient } from './authAccount.js';

const accountUrl = 'https://id.example.test/realms/demo/account';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// The GET /account?userProfileMetadata=true body, as Keycloak 26.8.2 returned it (docs/auth.md).
const profileBody = {
  id: 'u1',
  username: 'bob',
  email: 'bob@example.test',
  firstName: 'Bob',
  lastName: 'T',
  attributes: { phone: ['123'] },
  userProfileMetadata: {
    groups: [{ name: 'user-metadata', displayHeader: 'User metadata' }],
    attributes: [
      { name: 'username', displayName: '${username}', required: true, readOnly: true, validators: { length: { min: 3, max: 255 } }, multivalued: false },
      { name: 'email', displayName: '${email}', required: true, readOnly: false, validators: { email: {} }, multivalued: false },
      { name: 'firstName', displayName: '${firstName}', required: true, readOnly: false, validators: {}, multivalued: false },
      { name: 'phone', displayName: 'Phone', required: false, readOnly: false, validators: {}, group: 'user-metadata', multivalued: false },
      { name: 'nickname', required: false, readOnly: false, validators: {} },
    ],
  },
};

describe('createAccountClient', () => {
  test('profile reads and updates preserve an attribute named __proto__', async () => {
    const name = '__proto__';
    const attributes = { [name]: ['blue'] };
    const fetch = vi.fn(async (_url: RequestInfo | URL, _init?: RequestInit) => json({ attributes, userProfileMetadata: { attributes: [{ name }] } }));
    const client = createAccountClient({ accountUrl, getToken: () => 'token', fetch });
    const profile = await client.getProfile();
    expect(Object.keys(profile.values)).toEqual([name]);
    await client.updateProfile(profile.values);
    expect(JSON.parse(String(fetch.mock.calls[1][1]?.body))).toEqual({ attributes });
  });

  test('reads the profile with its metadata and the values per attribute', async () => {
    const fetch = vi.fn(async () => json(profileBody));
    const client = createAccountClient({ accountUrl, getToken: () => 'token', fetch, translate: (key) => ({ username: 'Username' })[key], locale: 'de' });
    const profile = await client.getProfile();
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${accountUrl}/?userProfileMetadata=true`);
    const headers = new Headers(init.headers);
    expect([headers.get('Authorization'), headers.get('Accept-Language'), init.credentials]).toEqual(['Bearer token', 'de', 'omit']);
    expect(profile.id).toBe('u1');
    expect(profile.values).toEqual({ username: ['bob'], email: ['bob@example.test'], firstName: ['Bob'], phone: ['123'], nickname: [''] });
    expect(profile.fields.map((f) => [f.name, f.label, f.input, f.readOnly])).toEqual([
      ['username', 'Username', 'text', true],
      ['email', 'email', 'email', false],
      ['firstName', 'firstName', 'text', false],
      ['phone', 'Phone', 'text', false],
      ['nickname', 'nickname', 'text', false],
    ]);
    expect(profile.fields[3]?.group).toEqual({ name: 'user-metadata', header: 'User metadata' });
  });

  test('updates root fields and attributes in Keycloak shape', async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 204 }));
    await createAccountClient({ accountUrl: `${accountUrl}/`, getToken: async () => 'token', fetch }).updateProfile({
      email: ['new@example.test'],
      firstName: [''],
      phone: ['1', ''],
    });
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(`${accountUrl}/`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({ attributes: { phone: ['1'] }, email: 'new@example.test', firstName: '' });
  });

  test('maps Keycloak field errors and status codes', async () => {
    const invalid = createAccountClient({
      accountUrl,
      getToken: () => 't',
      fetch: async () => json([{ field: 'email', errorMessage: 'invalidEmailMessage', params: ['email', 'x'] }, { bogus: 1 }], 400),
    });
    await expect(invalid.updateProfile({ email: ['x'] })).rejects.toMatchObject({
      code: 'account-invalid',
      fieldErrors: [{ field: 'email', messageKey: 'invalidEmailMessage', params: ['x'] }],
    });
    const single = createAccountClient({ accountUrl, getToken: () => 't', fetch: async () => json({ errorMessage: 'error-user-attribute-read-only' }, 400) });
    await expect(single.updateProfile({})).rejects.toMatchObject({ fieldErrors: [{ field: '', messageKey: 'error-user-attribute-read-only', params: [] }] });
    const wrapped = createAccountClient({ accountUrl, getToken: () => 't', fetch: async () => json({ errors: [{ field: 'f', errorMessage: 'm' }] }, 400) });
    await expect(wrapped.updateProfile({})).rejects.toMatchObject({ fieldErrors: [{ field: 'f', messageKey: 'm', params: [] }] });
    const unreadable = createAccountClient({ accountUrl, getToken: () => 't', fetch: async () => new Response('x', { status: 400 }) });
    await expect(unreadable.updateProfile({})).rejects.toMatchObject({ code: 'account-invalid', fieldErrors: [] });
    const statuses: [number, string][] = [
      [401, 'account-unauthorized'],
      [403, 'account-forbidden'],
      [500, 'account-unavailable'],
    ];
    for (const [status, code] of statuses) {
      const client = createAccountClient({ accountUrl, getToken: () => 't', fetch: async () => new Response(null, { status }) });
      await expect(client.getProfile()).rejects.toThrow(code);
      await expect(client.updateProfile({})).rejects.toThrow(code);
    }
  });

  test('fails closed without a token, on network errors and on bad bodies', async () => {
    await expect(createAccountClient({ accountUrl, getToken: () => null, fetch: vi.fn() }).getProfile()).rejects.toThrow('account-unauthorized');
    await expect(
      createAccountClient({
        accountUrl,
        getToken: () => 't',
        fetch: async () => {
          throw new TypeError('offline');
        },
      }).getProfile(),
    ).rejects.toThrow('account-unavailable');
    await expect(createAccountClient({ accountUrl, getToken: () => 't', fetch: async () => new Response('not json') }).getProfile()).rejects.toThrow('account-response');
    await expect(createAccountClient({ accountUrl, getToken: () => 't', fetch: async () => json({ username: 'x' }) }).getProfile()).rejects.toThrow('account-response');
    expect(() => createAccountClient({ accountUrl: 'https://u:p@id.example.test/realms/demo/account', getToken: () => 't' })).toThrow(AccountError);
  });

  test('lists linked accounts', async () => {
    const client = createAccountClient({
      accountUrl,
      getToken: () => 't',
      fetch: async () => json([{ providerAlias: 'github', displayName: 'GitHub', connected: true }, { providerAlias: 'google' }, { bogus: 1 }]),
    });
    expect(await client.linkedAccounts()).toEqual([
      { alias: 'github', displayName: 'GitHub', connected: true },
      { alias: 'google', displayName: 'google', connected: false },
    ]);
    await expect(createAccountClient({ accountUrl, getToken: () => 't', fetch: async () => new Response(null, { status: 500 }) }).linkedAccounts()).rejects.toThrow(
      'account-unavailable',
    );
    await expect(createAccountClient({ accountUrl, getToken: () => 't', fetch: async () => new Response('x') }).linkedAccounts()).rejects.toThrow('account-response');
  });
});
