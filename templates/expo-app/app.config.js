function httpsUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw new Error('product-config-url');
  return value.replace(/\/$/, '');
}

module.exports = ({ config }) => {
  const defaults = config.extra.product;
  const scheme = process.env.EXPO_PUBLIC_PRODUCT_SCHEME || defaults.scheme;
  const clientId = process.env.EXPO_PUBLIC_PRODUCT_CLIENT_ID || defaults.clientId;
  const loginSettingsUrl = process.env.EXPO_PUBLIC_PRODUCT_LOGIN_SETTINGS_URL || defaults.loginSettingsUrl;
  if (!/^[a-z][a-z0-9.-]*$/.test(scheme) || ['http', 'https', 'exp', 'exps'].includes(scheme)) throw new Error('product-config-scheme');
  if (!clientId.trim()) throw new Error('product-config-client');
  return {
    ...config,
    scheme,
    extra: {
      ...config.extra,
      product: {
        clientId,
        scheme,
        issuer: httpsUrl(process.env.EXPO_PUBLIC_PRODUCT_ISSUER || defaults.issuer),
        serverUrl: httpsUrl(process.env.EXPO_PUBLIC_PRODUCT_SERVER_URL || defaults.serverUrl),
        ...(loginSettingsUrl ? { loginSettingsUrl: httpsUrl(loginSettingsUrl) } : {}),
      },
    },
  };
};
