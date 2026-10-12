# @moabualruz/rice-ui-core

Headless core of the Rice UI foundation. Plain TypeScript plus React hooks; no DOM and no React Native import,
so it runs in a web page, a Tauri webview, React Native and plain Node. It carries no product API types: each
product binds its own generated `paths`.

- `createProductClient<Paths>(options)`: openapi-fetch client with Bearer from `getToken`, one refresh and
  retry after a 401 (`onUnauthorized`), `timeoutMs`, `cache: no-store` reads and an injectable `fetch`.
- `unwrap`, `ApiError` (status, raw body, normalized `ApiErrorObject`, `retryAfterMs`), `parseApiErrorObject`,
  `parseRetryAfter`.
- `useLoad`: keep-alive data hook with automatic retry of network failures, 408, 429 and 5xx (Retry-After is
  honored, capped at `maxRetryDelayMs`; a request timeout counts as retryable).
- `subscribe(url, options)`: fetch-based Server-Sent Events with Last-Event-ID replay, jittered capped
  backoff, server `retry:`, heartbeat timeout, abort and a terminal state for 401, 403 and other 4xx.
- `useLive(load, deps, options)`: `useLoad` that refetches on events, coalesced to one refetch in flight,
  paused while inactive, polling when the platform cannot stream, with a `stale` flag.

## Live updates (`subscribe`, `useLive`)

States: `connecting`, `open`, `reconnecting`, `closed`, `failed`. A `failed` stream carries a reason:
`unauthorized` (401), `forbidden` (403), `http` (another terminal status or a 204), `protocol` (the response
is not `text/event-stream`) or `unsupported` (the platform `fetch` returned no readable body). Only
`unsupported` makes `useLive` fall back to polling; a 401 is reported, never retried.

Platforms. Web and Tauri: the global `fetch` streams. React Native: pass a streaming fetch, for example
`expo/fetch`, as `stream.fetch`; the plain React Native `fetch` returns no body, which `subscribe` reports as
`unsupported`, so `useLive` polls. Tauri webview origins (`tauri://localhost`, `http://tauri.localhost`) are
cross-origin to the product server: the server must answer the preflight for `Authorization` and
`Last-Event-ID` and list those origins; see the stub's CORS answers in `test/stub-server.ts`.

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
