import { useEffect, useState } from 'react';
import { discoverOidc, type OidcOptions, type OidcProvider } from './oidc.js';
import { clip } from './viewerText.js';

// Realm-config-driven authentication, headless (docs/auth.md). One normalized description of what a Keycloak realm
// lets a person do at sign-in, read from three sources: the OIDC discovery document and the realm's public info
// (anonymous, always available), and an optional allow-listed projection the product serves (the admin API that holds
// the other flags is never readable anonymously). A flag no source states is undefined, and every screen treats
// undefined as "hide the part; the hosted Keycloak page still offers it".

export type AuthIdentityProvider = { alias: string; displayName: string; providerId?: string };
export type AuthLocale = { tag: string; label: string };

/** The password policy rules a sign-up or password change can hint at (Keycloak policy ids). */
export type AuthPasswordPolicy = {
  length?: number;
  maxLength?: number;
  digits?: number;
  lowerCase?: number;
  upperCase?: number;
  specialChars?: number;
  notUsername?: boolean;
  notEmail?: boolean;
  passwordHistory?: number;
};

/** The realm flags a sign-in screen reads. Undefined means no source stated it. */
export type AuthRealmFlags = {
  registrationAllowed?: boolean;
  resetPasswordAllowed?: boolean;
  rememberMe?: boolean;
  loginWithEmailAllowed?: boolean;
  registrationEmailAsUsername?: boolean;
  /** False when the realm signs in without a password (passkeys or an identity provider only). */
  passwordLogin?: boolean;
};

export type AuthSettingSource = 'discovery' | 'realm' | 'product';

export type AuthRealmSettings = AuthRealmFlags & {
  realm: string;
  displayName?: string;
  issuer: string;
  accountUrl?: string;
  locales?: { supported: AuthLocale[]; defaultTag?: string };
  identityProviders?: AuthIdentityProvider[];
  passwordPolicy?: AuthPasswordPolicy;
  /** Where each stated setting came from, for diagnostics and tests. */
  sources: Partial<Record<keyof AuthRealmFlags | 'displayName' | 'locales' | 'identityProviders' | 'passwordPolicy', AuthSettingSource>>;
  provider: OidcProvider;
};

/**
 * The public login settings a product may serve beside Keycloak (for example from its backend, which reads the admin
 * API with a service account that holds view-realm and view-identity-providers). Only these keys cross; nothing in
 * it is a secret. `projectPublicLoginSettings` builds it from the admin representations.
 */
export type PublicLoginSettings = AuthRealmFlags & {
  displayName?: string;
  locales?: { supported: string[]; defaultTag?: string };
  identityProviders?: AuthIdentityProvider[];
  passwordPolicy?: AuthPasswordPolicy;
};

export class AuthRealmError extends Error {
  constructor(readonly code: 'auth-realm-issuer' | 'auth-realm-info' | 'auth-realm-settings') {
    super(code);
    this.name = 'AuthRealmError';
  }
}

const POLICY_NUMBERS = ['length', 'maxLength', 'digits', 'lowerCase', 'upperCase', 'specialChars', 'passwordHistory'] as const;
const POLICY_FLAGS = ['notUsername', 'notEmail'] as const;
const FLAG_KEYS = ['registrationAllowed', 'resetPasswordAllowed', 'rememberMe', 'loginWithEmailAllowed', 'registrationEmailAsUsername', 'passwordLogin'] as const;
const MAX_TEXT = 200;
const MAX_LIST = 64;
const ALIAS = /^[A-Za-z0-9._-]{1,100}$/;
const LOCALE_TAG = /^[A-Za-z]{2,8}(?:[-_][A-Za-z0-9]{1,8}){0,4}$/;

/**
 * parsePasswordPolicy reads the admin representation's policy string ("length(12) and digits(1) and notUsername(undefined)").
 * Unknown policies (hashing, regular expressions, expiry) carry no hint and are dropped.
 */
export function parsePasswordPolicy(policy: string | undefined | null): AuthPasswordPolicy {
  const result: AuthPasswordPolicy = {};
  if (!policy) return result;
  for (const part of policy.split(/\s+and\s+/)) {
    const match = /^\s*([A-Za-z]+)\s*\(([^)]*)\)\s*$/.exec(part);
    if (!match) continue;
    const [, id = '', raw = ''] = match;
    if ((POLICY_FLAGS as readonly string[]).includes(id)) result[id as (typeof POLICY_FLAGS)[number]] = true;
    else if ((POLICY_NUMBERS as readonly string[]).includes(id)) {
      const value = Number.parseInt(raw, 10);
      if (Number.isSafeInteger(value) && value >= 0) result[id as (typeof POLICY_NUMBERS)[number]] = value;
    }
  }
  return result;
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? clip(value, MAX_TEXT).text : undefined;
}

function policyOf(value: unknown): AuthPasswordPolicy | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const source = value as Record<string, unknown>;
  const result: AuthPasswordPolicy = {};
  for (const key of POLICY_NUMBERS) {
    const n = source[key];
    if (typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 && n <= 4096) result[key] = n;
  }
  for (const key of POLICY_FLAGS) if (source[key] === true) result[key] = true;
  return result;
}

function providersOf(value: unknown): AuthIdentityProvider[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const result: AuthIdentityProvider[] = [];
  for (const item of value.slice(0, MAX_LIST)) {
    if (!item || typeof item !== 'object') continue;
    const { alias, displayName, providerId } = item as Record<string, unknown>;
    if (typeof alias !== 'string' || !ALIAS.test(alias)) continue;
    const provider: AuthIdentityProvider = { alias, displayName: text(displayName) ?? alias };
    const id = text(providerId);
    if (id) provider.providerId = id;
    result.push(provider);
  }
  return result;
}

/**
 * parsePublicLoginSettings validates untrusted JSON into PublicLoginSettings: unknown keys are dropped, strings and
 * lists are bounded, and a value of the wrong type is left out (unknown) rather than guessed.
 */
export function parsePublicLoginSettings(value: unknown): PublicLoginSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new AuthRealmError('auth-realm-settings');
  const source = value as Record<string, unknown>;
  const result: PublicLoginSettings = {};
  for (const key of FLAG_KEYS) if (typeof source[key] === 'boolean') result[key] = source[key] as boolean;
  const displayName = text(source.displayName);
  if (displayName) result.displayName = displayName;
  const locales = source.locales as { supported?: unknown; defaultTag?: unknown } | undefined;
  if (locales && Array.isArray(locales.supported)) {
    const supported = locales.supported.filter((tag): tag is string => typeof tag === 'string' && LOCALE_TAG.test(tag)).slice(0, MAX_LIST);
    result.locales = { supported };
    if (typeof locales.defaultTag === 'string' && supported.includes(locales.defaultTag)) result.locales.defaultTag = locales.defaultTag;
  }
  const providers = providersOf(source.identityProviders);
  if (providers) result.identityProviders = providers;
  const policy = policyOf(source.passwordPolicy);
  if (policy) result.passwordPolicy = policy;
  return result;
}

/** The fields of the Keycloak admin RealmRepresentation the projection reads. */
export type AdminRealmRepresentation = {
  displayName?: string;
  registrationAllowed?: boolean;
  resetPasswordAllowed?: boolean;
  rememberMe?: boolean;
  loginWithEmailAllowed?: boolean;
  registrationEmailAsUsername?: boolean;
  internationalizationEnabled?: boolean;
  supportedLocales?: string[];
  defaultLocale?: string;
  passwordPolicy?: string;
};

/** The fields of the Keycloak admin IdentityProviderRepresentation the projection reads. */
export type AdminIdentityProviderRepresentation = {
  alias?: string;
  displayName?: string;
  providerId?: string;
  enabled?: boolean;
  /** Keycloak 26 and later. */
  hideOnLogin?: boolean;
  /** Keycloak 25 and earlier keep the same flag as `hideOnLoginPage: "true"` in the config. */
  config?: Record<string, string | undefined>;
};

/**
 * projectPublicLoginSettings keeps only what a sign-in screen needs from the admin representations, for a product
 * backend to serve anonymously. Disabled and hidden identity providers are dropped; locales only when the realm has
 * internationalization on.
 */
export function projectPublicLoginSettings(realm: AdminRealmRepresentation, identityProviders: AdminIdentityProviderRepresentation[] = []): PublicLoginSettings {
  return parsePublicLoginSettings({
    displayName: realm.displayName,
    registrationAllowed: realm.registrationAllowed === true,
    resetPasswordAllowed: realm.resetPasswordAllowed === true,
    rememberMe: realm.rememberMe === true,
    loginWithEmailAllowed: realm.loginWithEmailAllowed !== false,
    registrationEmailAsUsername: realm.registrationEmailAsUsername === true,
    ...(realm.internationalizationEnabled ? { locales: { supported: realm.supportedLocales ?? [], defaultTag: realm.defaultLocale } } : {}),
    identityProviders: identityProviders.filter((p) => p.enabled !== false && p.hideOnLogin !== true && p.config?.hideOnLoginPage !== 'true'),
    passwordPolicy: parsePasswordPolicy(realm.passwordPolicy),
  });
}

/** localeLabel names a locale in its own language ("Deutsch"), or returns the tag where Intl.DisplayNames is missing. */
export function localeLabel(tag: string): string {
  try {
    const name = new Intl.DisplayNames([tag], { type: 'language' }).of(tag);
    return name ? name.charAt(0).toLocaleUpperCase(tag) + name.slice(1) : tag;
  } catch {
    return tag;
  }
}

/** realmOfIssuer returns the realm name of a Keycloak issuer (https://host/realms/<name>). */
export function realmOfIssuer(issuer: string): string {
  let url: URL;
  try {
    url = new URL(issuer);
  } catch {
    throw new AuthRealmError('auth-realm-issuer');
  }
  const match = /\/realms\/([^/]+)\/?$/.exec(url.pathname);
  if (!match?.[1]) throw new AuthRealmError('auth-realm-issuer');
  return decodeURIComponent(match[1]);
}

export type LoadRealmSettingsOptions = OidcOptions & {
  issuer: string;
  /** The product's public login settings: the parsed object, or a URL that serves it as JSON. */
  loginSettings?: PublicLoginSettings | string;
  signal?: AbortSignal;
};

async function json(url: string, options: LoadRealmSettingsOptions): Promise<unknown> {
  const response = await (options.fetch ?? globalThis.fetch)(url, { headers: { Accept: 'application/json' }, signal: options.signal, credentials: 'omit' });
  if (!response.ok) throw new AuthRealmError('auth-realm-info');
  return response.json();
}

/**
 * combineRealmSettings merges the anonymous sources and the product projection into one settings object. The
 * discovery document states registration (`prompt_values_supported` lists `create` exactly when the realm allows
 * registration, Keycloak 26.1 and later); the product projection states everything else and wins where both speak.
 */
export function combineRealmSettings(provider: OidcProvider, realmInfo: unknown, product?: PublicLoginSettings): AuthRealmSettings {
  const realm = realmOfIssuer(provider.issuer);
  const info = (realmInfo && typeof realmInfo === 'object' ? realmInfo : {}) as Record<string, unknown>;
  if (info.realm !== undefined && info.realm !== realm) throw new AuthRealmError('auth-realm-info');
  const settings: AuthRealmSettings = { realm, issuer: provider.issuer, provider, sources: {} };
  const account = text(info['account-service']);
  if (account) settings.accountUrl = account;
  const prompts = (provider as { prompt_values_supported?: unknown }).prompt_values_supported;
  if (Array.isArray(prompts)) {
    settings.registrationAllowed = prompts.includes('create');
    settings.sources.registrationAllowed = 'discovery';
  }
  if (!product) return settings;
  for (const key of FLAG_KEYS) {
    const value = product[key];
    if (value === undefined) continue;
    settings[key] = value;
    settings.sources[key] = 'product';
  }
  if (product.displayName) {
    settings.displayName = product.displayName;
    settings.sources.displayName = 'product';
  }
  if (product.locales) {
    settings.locales = { supported: product.locales.supported.map((tag) => ({ tag, label: localeLabel(tag) })) };
    if (product.locales.defaultTag) settings.locales.defaultTag = product.locales.defaultTag;
    settings.sources.locales = 'product';
  }
  if (product.identityProviders) {
    settings.identityProviders = product.identityProviders;
    settings.sources.identityProviders = 'product';
  }
  if (product.passwordPolicy) {
    settings.passwordPolicy = product.passwordPolicy;
    settings.sources.passwordPolicy = 'product';
  }
  return settings;
}

/** loadRealmSettings reads discovery, the realm's public info and the optional product projection. */
export async function loadRealmSettings(options: LoadRealmSettingsOptions): Promise<AuthRealmSettings> {
  realmOfIssuer(options.issuer);
  const provider = await discoverOidc(options.issuer, options);
  const [info, product] = await Promise.all([
    json(provider.issuer, options).catch(() => {
      throw new AuthRealmError('auth-realm-info');
    }),
    typeof options.loginSettings === 'string'
      ? json(options.loginSettings, options).then(parsePublicLoginSettings, () => {
          throw new AuthRealmError('auth-realm-settings');
        })
      : Promise.resolve(options.loginSettings),
  ]);
  return combineRealmSettings(provider, info, product);
}

export type RealmSettingsState = { settings: AuthRealmSettings | null; error: string | null; loading: boolean };

/** useRealmSettings loads once per issuer and settings source. Errors carry the AuthRealmError or OidcError code. Null input returns to idle. */
export function useRealmSettings(options: LoadRealmSettingsOptions | null): RealmSettingsState {
  const [state, setState] = useState<RealmSettingsState>({ settings: null, error: null, loading: options !== null });
  const key = options ? `${options.issuer}\n${typeof options.loginSettings === 'string' ? options.loginSettings : JSON.stringify(options.loginSettings ?? null)}` : '';
  // biome-ignore lint/correctness/useExhaustiveDependencies: the key captures the inputs that change what is loaded
  useEffect(() => {
    if (!options) {
      setState({ settings: null, error: null, loading: false });
      return;
    }
    const controller = new AbortController();
    setState({ settings: null, error: null, loading: true });
    loadRealmSettings({ ...options, signal: controller.signal }).then(
      (settings) => {
        if (!controller.signal.aborted) setState({ settings, error: null, loading: false });
      },
      (error: unknown) => {
        if (!controller.signal.aborted) setState({ settings: null, error: error instanceof Error ? error.message : 'auth-realm-info', loading: false });
      },
    );
    return () => controller.abort();
  }, [key]);
  return state;
}
