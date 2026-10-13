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

## Live updates (`subscribe`, `useLive`)

States: `connecting`, `open`, `reconnecting`, `closed`, `failed`. A `failed` stream carries a reason:
`unauthorized` (401), `forbidden` (403), `http` (another terminal status or a 204), `protocol` (the response
is not `text/event-stream`) or `unsupported` (the platform `fetch` returned no readable body). Only
`unsupported` makes `useLive` fall back to polling; a 401 is reported, never retried.

Platforms. Web and Tauri: the global `fetch` streams. React Native: the plain React Native `fetch` returns no body,
which `subscribe` reports as `unsupported` (`useLive` then polls), so pass a streaming fetch such as `expo/fetch` as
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

## Tests

`npm test -w @moabualruz/rice-ui-core` builds `dist`, then runs vitest. `test/stub-server.ts` is a loopback
HTTP stub of an api/v1 server (JSON, errors, auth, CORS preflight, slow route, cookie echo and an SSE route
with a replayable event log) shared by the client, `useLoad`, SSE and `useLive` tests. `test/fixtures` holds
a small OpenAPI 3.1 file and its `openapi-typescript` output (`npm run gen:fixture`).
