import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { boundedFetch, requireConnection } from '../src/product.ts';

const adopted = JSON.parse(await readFile(new URL('../product.config.json', import.meta.url), 'utf8'));
const product = {
  name: 'REPLACE_ME_PRODUCT',
  server: { enabled: false, url: 'https://REPLACE_ME_SERVER.invalid' },
  oidc: {
    enabled: false,
    issuer: 'https://REPLACE_ME_ISSUER.invalid',
    authorizationEndpoint: 'https://REPLACE_ME_ISSUER.invalid/authorize',
    tokenEndpoint: 'https://REPLACE_ME_ISSUER.invalid/token',
    clientId: 'REPLACE_ME_CLIENT_ID',
  },
};
const enabled = {
  ...product,
  server: { enabled: true, url: 'https://product.example' },
  oidc: {
    enabled: true,
    issuer: 'https://identity.example',
    authorizationEndpoint: 'https://identity.example/authorize',
    tokenEndpoint: 'https://identity.example/token',
    clientId: 'public-desktop-client',
  },
};

test('default and incomplete configurations cannot connect', () => {
  assert.throws(() => requireConnection(product), /product-connection-disabled/);
  assert.throws(() => requireConnection({ ...product, server: { ...product.server, enabled: true } }), /product-configuration/);
  assert.throws(() => requireConnection({ ...enabled, oidc: { ...enabled.oidc, enabled: false } }), /product-connection-disabled/);
});

test('adopted configuration is disabled or fully configured', () => {
  if (!adopted.server.enabled && !adopted.oidc.enabled) {
    assert.throws(() => requireConnection(adopted), /product-connection-disabled/);
  } else {
    assert.ok(requireConnection(adopted).origins.length > 0);
  }
});

test('configured endpoints must be HTTPS without credentials, fragments or query', () => {
  for (const url of [
    'http://product.example',
    'https://user:private@product.example',
    'https://product.example/#private',
    'https://product.example/?private',
    'https://REPLACE_ME_SERVER.invalid',
  ]) {
    assert.throws(() => requireConnection({ ...enabled, server: { enabled: true, url } }), /product-configuration/);
  }
  assert.deepEqual(requireConnection(enabled).origins, ['https://product.example', 'https://identity.example']);
});

test('optional login settings URL is HTTPS-validated and adds its origin only when set', () => {
  assert.equal(requireConnection(enabled).loginSettingsUrl, undefined);
  const projected = requireConnection({ ...enabled, oidc: { ...enabled.oidc, loginSettingsUrl: 'https://product.example/public/login-settings' } });
  assert.equal(projected.loginSettingsUrl, 'https://product.example/public/login-settings');
  assert.deepEqual(projected.origins, ['https://product.example', 'https://identity.example']);
  const separate = requireConnection({ ...enabled, oidc: { ...enabled.oidc, loginSettingsUrl: 'https://settings.example/login' } });
  assert.deepEqual(separate.origins, ['https://product.example', 'https://identity.example', 'https://settings.example']);
  for (const url of [
    'http://settings.example/login',
    'https://user:private@settings.example',
    'https://settings.example/?q',
    'https://settings.example/#f',
    'https://REPLACE_ME.invalid',
    '',
  ]) {
    assert.throws(() => requireConnection({ ...enabled, oidc: { ...enabled.oidc, loginSettingsUrl: url } }), /product-configuration/);
  }
});

test('transport refuses unconfigured origins and redirects before a credential can leave', async () => {
  const calls = [];
  const transport = boundedFetch(requireConnection(enabled), async (input, init) => {
    calls.push({ input, init });
    return new Response('{}', { headers: { 'Content-Type': 'application/json' } });
  });
  await assert.rejects(transport('https://untrusted.example'), /product-request-origin/);
  await assert.rejects(transport('https://user:private@product.example'), /product-request-origin/);
  await assert.rejects(transport('http://product.example'), /product-request-origin/);
  assert.equal(calls.length, 0);
  await transport(new Request('https://product.example/api/v1', { headers: { Authorization: 'Bearer public-fixture' } }));
  assert.equal(calls.length, 1);
  assert.equal(calls[0].init.redirect, 'error');
  assert.equal(calls[0].init.credentials, 'omit');
  assert.ok(calls[0].init.signal instanceof AbortSignal);
});

test('transport preserves caller cancellation', async () => {
  const controller = new AbortController();
  controller.abort();
  const transport = boundedFetch(requireConnection(enabled), async (_input, init) => {
    assert.equal(init.signal.aborted, true);
    return new Response();
  });
  await transport(new Request('https://product.example/api/v1', { signal: controller.signal }));
});
