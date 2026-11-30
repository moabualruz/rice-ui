export type ProductConfig = {
  name: string;
  server: { enabled: boolean; url: string };
  oidc: {
    enabled: boolean;
    issuer: string;
    authorizationEndpoint: string;
    tokenEndpoint: string;
    clientId: string;
    /** Optional HTTPS URL of the product's public login settings (core `projectPublicLoginSettings`). */
    loginSettingsUrl?: string;
  };
};

export type Connection = {
  serverUrl: string;
  issuer: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  clientId: string;
  loginSettingsUrl?: string;
  origins: string[];
};

function configuredUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error('product-configuration');
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.hash || url.search || url.hostname.endsWith('.invalid')) {
    throw new Error('product-configuration');
  }
  return url;
}

export function requireConnection(product: ProductConfig): Connection {
  if (!product.server.enabled) throw new Error('product-connection-disabled');
  const server = configuredUrl(product.server.url);
  if (!product.oidc.enabled) throw new Error('product-connection-disabled');
  const issuer = configuredUrl(product.oidc.issuer);
  const authorization = configuredUrl(product.oidc.authorizationEndpoint);
  const token = configuredUrl(product.oidc.tokenEndpoint);
  const loginSettings = product.oidc.loginSettingsUrl === undefined ? undefined : configuredUrl(product.oidc.loginSettingsUrl);
  if (!product.oidc.clientId || product.oidc.clientId.startsWith('REPLACE_ME')) {
    throw new Error('product-configuration');
  }
  return {
    serverUrl: server.href,
    issuer: issuer.href,
    authorizationEndpoint: authorization.href,
    tokenEndpoint: token.href,
    clientId: product.oidc.clientId,
    ...(loginSettings ? { loginSettingsUrl: loginSettings.href } : {}),
    origins: [...new Set([server.origin, issuer.origin, authorization.origin, token.origin, ...(loginSettings ? [loginSettings.origin] : [])])],
  };
}

export function boundedFetch(connection: Connection, transport: typeof fetch = globalThis.fetch): typeof fetch {
  return async (input, init) => {
    let url: URL;
    try {
      url = new URL(input instanceof Request ? input.url : input.toString());
    } catch {
      throw new Error('product-request-origin');
    }
    if (url.username || url.password || url.hash || url.protocol !== 'https:' || !connection.origins.includes(url.origin)) {
      throw new Error('product-request-origin');
    }
    const request = new Request(input, init);
    return transport(request, {
      redirect: 'error',
      credentials: 'omit',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(15_000)]),
    });
  };
}
