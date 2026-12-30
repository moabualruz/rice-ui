# @moabualruz/rice-ui-core

Headless core of the Rice UI foundation. Plain TypeScript plus React hooks; no DOM and no React Native import,
so it runs in a web page, a Tauri webview, React Native and plain Node. It carries no product API types: each
product binds its own generated `paths`.

- `createProductClient<Paths>(options)`: openapi-fetch client with Bearer from `getToken`, one refresh and
  retry after a 401 (`onUnauthorized`), `timeoutMs`, `cache: no-store` reads and an injectable `fetch`.
- `unwrap`, `ApiError` (status, raw body, normalized `ApiErrorObject`, `retryAfterMs`, `retryable`), `parseApiErrorObject`,
  `serializeApiErrorObject`, `parseRetryAfter`. The error object carries every field of the rice-contracts api/v1 error
  (`class`, `code`, `message`, `correlationId`, `retry`, `requiredScopes`, `currentVersion`, `fields`); a field this version
  does not know is kept under `extra` and written back by `serializeApiErrorObject`. The 0.1.0 names (`requestId`,
  `retryAfterSeconds`, `requiredScope`) and the snake_case spellings still parse.
- `useLoad`: keep-alive data hook with automatic retry of network failures, 408, 429 and 5xx (Retry-After is
  honored, capped at `maxRetryDelayMs`; a request timeout counts as retryable; an error that carries `retryable`, such as an
  `ApiError` with the server's `retry.retryable`, is retried or not by that word whatever its status). `error` is the failure
  as text; `loadError` is the same failure as data (`message`, `status`, `class`, `code`, `correlationId`, `retryable`,
  `retryAfterMs`, `details`), so a product can show the code and correlation id and decide on its own retry. `useLive`
  returns `loadError` too.
- `@moabualruz/rice-ui-core/viewers`: the models behind `Diff`, `LogViewer` and `Timeline` (ticket 21): `buildDiff`, `splitRows`,
  `lineAnchor`, `parseLogLine` (SGR colors only, every other terminal sequence removed, lines bounded and neutralized), `searchLines`,
  `highlightSpans`, `rowWindow`, `groupTimeline`, `neutralize`, `decodeUtf8`. `diff` 9.0.0 and `anser` 2.3.5 are its dependencies; it
  throws `ViewerError` with the codes `invalid-patch` and `input-too-large`. See `docs/viewers.md`.
- `@moabualruz/rice-ui-core/graph`: the models behind `GraphCanvas`, `GraphOutline`, `ExplainTree` and `ImpactPreview` (ticket 22): `buildGraph`,
  `layeredLayout`, `neighbor`, `outline`, `explainFacts`, `flattenExplain`, `summarizeImpact`, `adviceText`, `canConfirmImpact`; an unknown count, source,
  revision or denominator is said as unknown and never becomes zero or a percent. See `docs/graph.md`.
- `subscribe(url, options)`: fetch-based Server-Sent Events with Last-Event-ID replay, jittered capped
  backoff, server `retry:`, heartbeat timeout, abort and a terminal state for 401, 403 and other 4xx.
- `useLive(load, deps, options)`: `useLoad` that refetches on events, coalesced to one refetch in flight,
  paused while inactive, polling when the platform cannot stream, with a `stale` flag.
  After a pause or disconnection, displayed data stays stale until a read started on resume or reconnect succeeds.
  Polling and loads without a stream URL keep their usual behavior.
- `usePagedQuery(options)`: TanStack Query `useInfiniteQuery` for the api/v1 page shape (`items`, `next_page_token`),
  with `page_size` default 50 and cap 200, `page_token`, `filter`, `order_by`, abort propagation, stable-ID deduplication
  through the required `getItemId`, 10 retained pages by default and no auth-error retry. Include `origin`, `principal`, `scope`, `resource`, the current
  session and query parameters. Install `QueryClientProvider` once at the product root. `invalidatePagedQueries(client,
  resource)` is the shared invalidation seam after successful create/update/delete mutations, SSE events and polling. Use
  `clearPagedQueries(client, resource?)` to cancel affected pages, reset the ones still mounted and remove the rest after logout, authorization revocation or session replacement.
  While mounted, the hook cancels and removes the previous query when origin, principal, session instance/epoch/revision, scope,
  page size, filter or ordering changes. On route unmount, TanStack Query retains pages for its configured `gcTime`; navigating back
  within that time resumes them, and after expiry the route starts at the first page. A session change uses a distinct query identity.
  If a refresh fails, `loadNextPage()` waits for a successful refetch before using a cursor again. Call `refetch()` to retry.
  Keep `useLoad` for independent single-resource reads; do not cache one resource in both hooks.
- `normalizeProblem(value)` recognizes Problem Details `type`, optional canonical `code`, and standard detail fields without
  fetching the `type` URI.

```tsx
const page = usePagedQuery({
  origin: productOrigin,
  principal: currentUserId,
  session,
  scope: 'items:read',
  resource: 'items',
  getItemId: (item) => item.id,
  filter: view.filter,
  orderBy: view.orderBy,
  fetchPage: async ({ page_size, page_token, filter, order_by, signal }) => {
    const result = await client.GET('/api/v1/items', {
      params: { query: { page_size, page_token, filter, order_by } },
      signal,
    });
    return unwrap(result);
  },
});

// After create, update, delete, an SSE event or a polling refresh:
await invalidatePagedQueries(queryClient, 'items');

// On logout, authorization revocation or account/session replacement:
await clearPagedQueries(queryClient);
```

Use `@moabualruz/rice-ui-web` `VirtualList` for semantic windowed DOM rows and `LazyRoute` for route imports with
loading/error states. `@moabualruz/rice-ui-native` `VirtualList` adapts paged results to FlashList; React Native screen imports
can be deferred with `React.lazy` and `Suspense`. Metro's native production bundle remains a single bundle unless the app
has separately qualified a byte-splitting mechanism.

## Sessions and OIDC (unreleased UI13 additions)

`TokenStore` has `get`, `set` and `clear`, synchronous or asynchronous. `createMemoryTokenStore()` never
persists to browser storage. `createSession({ store, refresh, onStateChange })` publishes a stable snapshot
with `state` (`anonymous`, `authenticated`, `expired`, `revoked`, `denied`) and a monotonically increasing
`revision`. Restore a secure-store credential with `await session.authenticate(await store.get() ?? undefined)`;
restore a cookie session only after the product's session endpoint confirms it with `session.authenticate()`.
`refresh` returns a fresh access token or null; concurrent refreshes share one promise. Storage writes are
ordered within a session. A refresh checks that the stored credential still matches before writing.
See [shared session storage](../../docs/auth.md#shared-session-storage) for the limits across processes. `session.invalidate('anonymous')` logs out.
A storage refusal throws a sanitized `SessionError` and never falls back to a less secure store.

```ts
const session = createSession({ store: createMemoryTokenStore(), refresh: productRefresh });
const client = createProductClient<paths>({ baseUrl: productOrigin, session });
const live = useLive(() => client.GET('/api/v1/items').then(unwrap), [scope], {
  session,
  url: `${productOrigin}/api/v1/events`,
});
```

Pass the same session to the client and every shared `useLoad`, `useLive` or standalone `subscribe`.
Session mode owns Bearer and the single 401 refresh; combining it with legacy `getToken` or
`onUnauthorized` is rejected. A terminal 401 becomes expired (revoked when the product code contains
`revoked`), and 403 becomes denied without retry. Both clear the store, close streams, stop polling/retries,
prevent late successful responses landing, and retain cached data only as stale. Reauthentication or a
replacement session hides all previous-session data immediately, including while its first reload is pending.
A late 401 from before logout cannot refresh or retry. Denial headers invalidate immediately; reading the
product error body happens afterward, and its revision-bound update cannot invalidate a newer login.
A `useLoad` with a session
adds `stale`; existing calls without one keep their return shape. `useSessionSnapshot(session)` renders
session changes. The raw product error is in `session.getSnapshot().failure.body` and `ApiError.body`,
unchanged; `ApiError.message` redacts request tokens even if a server echoes them. Do not log raw bodies,
token stores, refresh responses or OIDC results.

`createWebSession({ origin, csrf, header })` uses a same-origin HttpOnly cookie, no Bearer token, and
`credentials: 'same-origin'`. The async CSRF provider must return a value on every non-safe method
(GET/HEAD/OPTIONS are safe); the default header is `X-CSRF-Token`. A missing value or different origin
fails before fetch. The server still owns cookie flags, session validation, CSRF verification and revocation.

The realm-config-driven Keycloak model (realm settings, the declarative user profile and its validators, the redirect
parameters per intent, the Account REST profile client) is the `@moabualruz/rice-ui-core/auth` subpath; see `docs/auth.md`.
The user profile model alone (`normalizeUserProfile`, `profileSections`, `validateProfileField`, `passwordPolicyChecks`,
`profileValues`) is also `@moabualruz/rice-ui-core/auth/profile`, which loads no OIDC code, so the native renderers do not
pull the ESM-only `oauth4webapi` into a native Jest consumer.

OIDC is an opt-in `@moabualruz/rice-ui-core/oidc` subpath, so the session/client root does not load its
ESM-only dependency in a native Jest consumer. It uses `oauth4webapi` 3.8.8 (MIT, panva's maintained OAuth/OIDC implementation, Fetch/Web Crypto,
Node and browsers) rather than a custom PKCE or protocol parser. `discoverOidc(issuer)` binds discovery to
the configured issuer. `createPkce()` returns a memory-only verifier, S256 challenge, state and nonce.
`buildAuthorizeUrl(provider, { clientId, redirectUri, pkce, scopes, extraParams })` requests code flow only (extra parameters such as `prompt`, `kc_idp_hint` or `ui_locales` may not replace a protocol parameter), never puts
access/refresh tokens or the verifier in a URL. `exchangeCode(provider, { clientId, redirectUri, callbackUrl,
pkce })` checks the callback scheme/authority/path/state (including native opaque-origin URLs), rejects
fragments and reuse of the same transaction,
posts the verifier, checks nonce and returns `accessToken`, optional `refreshToken`/`expiresIn`, and
`displayClaims`. HTTPS is mandatory, except explicit `allowLoopbackHttp: true` for a local test OP.
Errors expose only stable `OidcError.code`, not provider response details. The library performs OIDC
protocol/claim checks, not JWT signature verification here. Display claims are not authorization:
products validate access tokens and own identity/group mapping and SCIM. Expo uses its auth-session
bridge for its native browser/crypto lifecycle; platform adapter and device qualification is still pending.

### Platform token-store bridges (device qualification pending)

`createTauriTokenStore(invoke, account)` delegates to three owned Tauri commands:
`session_store_get`, `session_store_set`, `session_store_clear`. Pass `@tauri-apps/api/core` `invoke`.
The desktop shell uses exact `keyring` 4.2.0 (MIT OR Apache-2.0, Rust 1.88 minimum), its `v1` OS
backends only: macOS Keychain, Linux Secret Service, Windows Credential Manager. No third-party Tauri
credential plugin, backup, crypto database or Stronghold surface is registered. The build manifest
restricts these commands through `allow-session-store-get`, `allow-session-store-set`, and
`allow-session-store-clear` on the local main window only. The service is the app identifier, not an
IPC argument; use a distinct ASCII account (letters, digits, dot, underscore, hyphen, 1 to 128 bytes)
for each product server. Only native `NoEntry` becomes null/idempotent clear; locked or unavailable
backends reject with stable errors, never an in-memory or file-store fallback. The Rust commands run
blocking OS operations off the webview thread and return no backend details or secret-bearing errors. `createExpoTokenStore(SecureStore, key)` accepts the `expo-secure-store` namespace
and uses getItemAsync/setItemAsync/deleteItemAsync with one validated key. Bridge failures are sanitized
`SessionError('session-storage')`. Neither bridge imports a platform runtime into the core root.
The factory tests prove delegation and refusal behavior only, not OS storage or device qualification.

## Live updates (`subscribe`, `useLive`)

States: `connecting`, `open`, `reconnecting`, `closed`, `failed`. A `failed` stream carries a reason:
`unauthorized` (401), `forbidden` (403), `http` (another terminal status or a 204), `protocol` (the response
is not `text/event-stream` or the resume ID cannot be sent unchanged in `Last-Event-ID`) or `unsupported`
(the platform `fetch` returned no readable body). With `polling: 'auto'`, only `unsupported` starts polling.
Changing to `'never'` stops polling and tries the stream again. If streaming is still unsupported, the hook reports the failure.
A session can renew once on a 401. A terminal 401 stops the stream.

If `onStateChange` throws, `onError` receives the error. If there is no error handler or the handler
itself throws, the runtime reports the observer error as an unhandled rejection. Reconnection and cleanup continue.

A `retry:` value or a `Retry-After` hint of the server is limited to 2147483647 ms, the longest delay of a timer.

Use header-safe event IDs, for example printable ASCII without leading or trailing spaces. If a supplied
or received cursor cannot be represented in the header, the connection attempt ends with `protocol`.
The subscriber retains the ID and stops retrying. Use the same header-safe format on both ends before
resuming.

Platforms. Web and Tauri: the global `fetch` streams. React Native: the plain React Native `fetch` returns no body,
which `subscribe` reports as `unsupported` (`useLive` then polls in automatic mode), so pass a streaming fetch such as `expo/fetch` as
`stream.fetch`. In an Expo SDK 57 app the global `fetch` already is that implementation (`expo/src/winter/runtime.native.ts`
installs it), and both routes streamed on the iOS simulator and the Android emulator (device proof below); injecting it
is still the explicit route for a bare React Native app.

Tauri webviews and CORS. The webview origins (`tauri://localhost` on macOS and Linux WebKit, `http://tauri.localhost` on
Windows WebView2) are cross-origin to the product server: the server must answer the preflight for `Authorization` and
`Last-Event-ID` (a non-safelisted header) and list those origins; see the stub's CORS answers in `test/stub-server.ts`.
Two findings from the webview probe (`apps/desktop/probe`, `scripts/desktop-probe.sh`): WebKit adds `Cache-Control` to the
preflight of a cross-origin request made with `cache: 'no-store'`, so `subscribe` and the product client now set that mode
only for same-origin or page-less (Node, React Native) requests (`bypassCache`) and the stream request carries no header
beyond `Accept`, `Authorization` and `Last-Event-ID`; and a cross-site cookie was not sent back by WebKit, so cross-origin
clients authenticate with the Bearer token, not a session cookie.

Parser. `eventsource-parser` 4.1.1 (MIT, no dependencies, source agnostic, last published 2026-09). Rejected:
`@microsoft/fetch-event-source` 2.0.1 (MIT, last published 2021, ties reconnects to page visibility and window
timers), `react-native-sse` 1.2.1 (MIT, last published 2024-03, XMLHttpRequest based, not preferred by the
spec). The parser handles CRLF, a leading BOM, multi-line data, comments and fields split across chunks.

### Compatibility with Rice Observe (documented, not coded)

Observe's `GET /api/watch` (read-only checkout at e72ad69, `internal/app/app.go` `watchHandler`) writes
unnamed events (`event` defaults to `message`) whose `id:` is the change-log cursor and whose `data:` is one
JSON `WatchMessage` (`schemaVersion`, `cursor` and the flattened change event, `kind` inside the data). It
reads the resume position from the `Last-Event-ID` header or the `after` query parameter, sends
`: keepalive` comment lines about once a second (well inside any heartbeat timeout), may send a
`bootstrap` or `reset` frame, and after a `reset` ends the response. Both facts fit `subscribe`: the
keepalive keeps the heartbeat timer alive, and the ended response reconnects with `Last-Event-ID` set to the
`reset` frame's id, which is the cursor the server wants. Observe's web code today keeps its own
`EventSource` plus reconcile callbacks (`null` message means "refetch") and the machine-health fan-out on top
of the events; Observe ticket OF-UI-2 keeps that fan-out and builds it on `subscribe`, mapping
`JSON.parse(event.data)` to `WatchMessage`. Source inspection shows a global middleware that accepts
`Authorization: Bearer <key>` (`bearerOK`); whether `/api/watch` accepts it on a configured instance is for
OF-UI-2 to confirm against a running server and record there.

## Component contracts and i18n (`/contracts`, `/i18n`)

`@moabualruz/rice-ui-core/contracts` holds the shared props type of each converted component (`PaginationProps`,
`I18nProviderProps`) and its English copy defaults; the web and native renderers both take exactly that type
(`docs/STANDARD.md`). `@moabualruz/rice-ui-core/i18n` is the kit i18n and RTL contract: typed message keys with English
defaults, the headless `MessageProvider` that the platform `I18nProvider` components wrap, `useLabels`, `useMessages`,
`useDirection`, `useI18n`, `directionOf` and `formatMessage` (`docs/i18n.md`). Both are headless: React context, no
platform import and no JSX.

## Field models (`/fields`)

`@moabualruz/rice-ui-core/fields` holds the headless models behind the value fields (`docs/forms.md`): local dates
(`isLocalDate`, `parseDateParts`, picker transport fixed to UTC noon), zoned date-time with an explicit transition choice
(`resolveDateTime`, `committedDateTime`, on `@internationalized/date`), exact money over bigint (`parseMoneyInput`,
`moneyToMinorUnits`, `minorUnitsToMoney`, `formatMoney`), text commit normalizers and `useTextCommit`, the commit hook both
TextField renderers share. Parsers return stable codes; the components turn them into words.

## Tests

`npm test -w @moabualruz/rice-ui-core` builds `dist`, then runs vitest. `test/stub-server.ts` is a loopback
HTTP stub of an api/v1 server (JSON, errors, auth, CORS preflight, slow route, cookie echo and an SSE route
with a replayable event log) shared by the client, `useLoad`, SSE and `useLive` tests. `test/fixtures` holds
a small OpenAPI 3.1 file and its `openapi-typescript` output (`npm run gen:fixture`).
