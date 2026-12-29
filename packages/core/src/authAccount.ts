import { type AuthProfileField, type AuthTranslate, type KeycloakProfileAttribute, type KeycloakProfileGroup, normalizeUserProfile } from './authProfile.js';

// The embedded profile flow (docs/auth.md): the Keycloak Account REST API with the access token the app already holds.
// The token needs the `account` audience and the manage-account role (the realm's default roles grant both; a user
// created by a realm import without default roles gets 401). Errors carry codes, never a response body or a token.

export class AccountError extends Error {
  constructor(
    readonly code: 'account-unauthorized' | 'account-forbidden' | 'account-invalid' | 'account-unavailable' | 'account-response',
    readonly fieldErrors: AccountFieldError[] = [],
  ) {
    super(code);
    this.name = 'AccountError';
  }
}

/** A field error from Keycloak: the attribute name, the realm message key and its parameters. */
export type AccountFieldError = { field: string; messageKey: string; params: string[] };

export type AccountProfile = {
  id?: string;
  fields: AuthProfileField[];
  /** The values as the form edits them: one list per attribute. */
  values: Record<string, string[]>;
};

export type AccountClientOptions = {
  /** The realm's account-service URL (`AuthRealmSettings.accountUrl`). */
  accountUrl: string;
  getToken: () => Promise<string | null> | string | null;
  fetch?: typeof globalThis.fetch;
  translate?: AuthTranslate;
  /** Sent as Accept-Language so validation messages come back in the screen's language. */
  locale?: string;
};

const ROOT_FIELDS = ['username', 'email', 'firstName', 'lastName'] as const;

type AccountRepresentation = {
  id?: string;
  username?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  attributes?: Record<string, string[]>;
  userProfileMetadata?: { attributes?: KeycloakProfileAttribute[]; groups?: KeycloakProfileGroup[] };
};

function fieldErrorsOf(body: unknown): AccountFieldError[] {
  const list = Array.isArray(body) ? body : body && typeof body === 'object' && 'errors' in body ? (body as { errors: unknown }).errors : [body];
  if (!Array.isArray(list)) return [];
  return list.flatMap((item) => {
    if (!item || typeof item !== 'object') return [];
    const { field, errorMessage, params } = item as Record<string, unknown>;
    if (typeof errorMessage !== 'string') return [];
    return [
      {
        field: typeof field === 'string' ? field : '',
        messageKey: errorMessage,
        params: Array.isArray(params) ? params.filter((p): p is string => typeof p === 'string').slice(1) : [],
      },
    ];
  });
}

/** createAccountClient reads and updates the signed-in person's profile through the Account REST API. */
export function createAccountClient(options: AccountClientOptions) {
  const base = new URL(options.accountUrl.endsWith('/') ? options.accountUrl : `${options.accountUrl}/`);
  if (base.username || base.password || base.hash) throw new AccountError('account-unavailable');
  const doFetch = options.fetch ?? globalThis.fetch;

  async function request(path: string, init: RequestInit = {}): Promise<Response> {
    const token = await options.getToken();
    if (!token) throw new AccountError('account-unauthorized');
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    headers.set('Accept', 'application/json');
    if (options.locale) headers.set('Accept-Language', options.locale);
    let response: Response;
    try {
      response = await doFetch(new URL(path, base).href, { ...init, headers, credentials: 'omit' });
    } catch {
      throw new AccountError('account-unavailable');
    }
    if (response.status === 401) throw new AccountError('account-unauthorized');
    if (response.status === 403) throw new AccountError('account-forbidden');
    return response;
  }

  return {
    async getProfile(): Promise<AccountProfile> {
      const response = await request('?userProfileMetadata=true');
      if (!response.ok) throw new AccountError('account-unavailable');
      let body: AccountRepresentation;
      try {
        body = (await response.json()) as AccountRepresentation;
      } catch {
        throw new AccountError('account-response');
      }
      const metadata = body.userProfileMetadata;
      if (!metadata?.attributes) throw new AccountError('account-response');
      const values: Record<string, string[]> = Object.create(null);
      const attributes = metadata.attributes.map((attribute) => {
        const root = (ROOT_FIELDS as readonly string[]).includes(attribute.name) ? body[attribute.name as (typeof ROOT_FIELDS)[number]] : undefined;
        const current = root !== undefined ? [root] : body.attributes && Object.hasOwn(body.attributes, attribute.name) ? body.attributes[attribute.name] : [];
        values[attribute.name] = current.length ? current : [''];
        return { ...attribute, values: current };
      });
      return {
        ...(body.id ? { id: body.id } : {}),
        fields: normalizeUserProfile(attributes, { translate: options.translate, groups: metadata.groups ?? [] }),
        values,
      };
    },

    /** updateProfile sends the edited values; a 400 becomes `account-invalid` with Keycloak's field errors. */
    async updateProfile(values: Record<string, string[]>): Promise<void> {
      const representation: AccountRepresentation = { attributes: Object.create(null) };
      for (const [name, list] of Object.entries(values)) {
        const present = list.filter((value) => value !== '');
        if ((ROOT_FIELDS as readonly string[]).includes(name)) representation[name as (typeof ROOT_FIELDS)[number]] = present[0] ?? '';
        else (representation.attributes as Record<string, string[]>)[name] = present;
      }
      const response = await request('', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(representation) });
      if (response.ok) return;
      if (response.status === 400) {
        let body: unknown = null;
        try {
          body = await response.json();
        } catch {
          // An unreadable error body still means the input was refused.
        }
        throw new AccountError('account-invalid', fieldErrorsOf(body));
      }
      throw new AccountError('account-unavailable');
    },

    /** linkedAccounts lists the identity providers and whether each is linked. */
    async linkedAccounts(): Promise<{ alias: string; displayName: string; connected: boolean }[]> {
      const response = await request('linked-accounts');
      if (!response.ok) throw new AccountError('account-unavailable');
      try {
        const body = (await response.json()) as { providerAlias?: string; displayName?: string; connected?: boolean }[];
        return body.flatMap((item) =>
          typeof item.providerAlias === 'string' ? [{ alias: item.providerAlias, displayName: item.displayName ?? item.providerAlias, connected: item.connected === true }] : [],
        );
      } catch {
        throw new AccountError('account-response');
      }
    },
  };
}

export type AccountClient = ReturnType<typeof createAccountClient>;
