// A real HTTP stub that behaves like a product api/v1 server, on a random loopback port. It is a test
// fixture for the core client (ticket 04) and is reused by the SSE subscriber (ticket 05) and the auth work
// (ticket 13). Plain Node, no DOM, no network beyond 127.0.0.1.
import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

import problemRegistry from '../../../contracts/rice-contracts/api-standard/v1/problems.json' with { type: 'json' };
import routeManifest from './fixtures/api-standard.routes.json' with { type: 'json' };
import type { components } from './fixtures/items.paths';

export type RecordedRequest = {
  method: string;
  path: string;
  query: URLSearchParams;
  headers: IncomingMessage['headers'];
  body: string;
};

export type ProblemBody = components['schemas']['Problem'];

export const VALID_TOKEN = 'good-token';
export const STUB_ROUTE_INVENTORY = routeManifest.routes.map(({ method, path, transport }) => ({ method, path, transport }));

// The api/v1 error classes the stub answers for, by status.
const PROBLEM_BY_STATUS: Record<number, { code: string; title: string; detail: string }> = {
  400: { code: 'invalid-argument', title: 'Invalid argument', detail: 'The pagination or query input is invalid.' },
  401: { code: 'unauthenticated', title: 'Unauthenticated', detail: 'Credentials are missing or expired.' },
  403: { code: 'permission-denied', title: 'Permission denied', detail: 'The required scope is not granted.' },
  404: { code: 'not-found', title: 'Not found', detail: 'The requested resource does not exist.' },
  409: { code: 'conflict', title: 'Conflict', detail: 'The item changed since it was read.' },
  422: { code: 'invalid-argument', title: 'Invalid argument', detail: 'The item name is required.' },
  408: { code: 'unavailable', title: 'Unavailable', detail: 'The request timed out.' },
  429: { code: 'rate-limited', title: 'Rate limited', detail: 'The request rate is too high.' },
  500: { code: 'internal', title: 'Internal error', detail: 'The backend failed.' },
  503: { code: 'unavailable', title: 'Unavailable', detail: 'The backend is unavailable.' },
};
const problemTypes = new Map(problemRegistry.types.map(({ code }) => [code, `${problemRegistry.baseType}${code}`]));

function problemType(code: string): string {
  const type = problemTypes.get(code);
  if (!type) throw new Error(`problem code is absent from the pinned registry: ${code}`);
  return type;
}

export type StubEvent = { id: number; event: string; data: string };

export class StubServer {
  readonly requests: RecordedRequest[] = [];
  // The token accepted by the session probe. Tests change it to simulate expiry and refresh.
  validToken = VALID_TOKEN;
  // Retry-After seconds sent with a 429. Undefined sends no header.
  retryAfterSeconds: number | undefined = 2;
  private server: Server = this.build();
  private sockets = new Set<import('node:net').Socket>();
  private port = 0;
  private host = '127.0.0.1';
  private items = new Map<string, { id: string; name: string; version: number }>([['a', { id: 'a', name: 'alpha', version: 3 }]]);
  private pageOffsets = new Map<string, { offset: number; filter: string; orderBy: string }>();
  private requestCounter = 0;
  private forced = new Map<string, number[]>();

  // Server-sent events on /api/v1/events. The log survives restart(), so a reconnecting client with a
  // Last-Event-ID gets what it missed.
  readonly events: StubEvent[] = [];
  // Send a retry: field to new subscribers, in milliseconds.
  sseRetryMs: number | undefined;
  // Send a comment line this often to each subscriber, in milliseconds. 0 sends none.
  sseHeartbeatMs = 0;
  // Require the Bearer token on /api/v1/events.
  sseRequireToken = false;
  // Content type of the watch response; set to something else to test a non-event-stream answer.
  sseContentType = 'text/event-stream';
  private sseClients = new Set<ServerResponse>();
  private nextEventId = 1;

  private build(): Server {
    const server = createServer((req, res) => {
      this.handle(req, res).catch((error: unknown) => {
        if (!res.headersSent) res.writeHead(500, { 'content-type': 'text/plain' });
        res.end(String(error));
      });
    });
    server.on('connection', (socket) => {
      this.sockets.add(socket);
      socket.on('close', () => this.sockets.delete(socket));
    });
    return server;
  }

  get url(): string {
    return `http://127.0.0.1:${this.port}`;
  }

  async start(port = 0, host = '127.0.0.1'): Promise<this> {
    this.host = host;
    await new Promise<void>((resolve, reject) => {
      this.server.once('error', reject);
      this.server.listen(port, host, () => {
        this.server.off('error', reject);
        resolve();
      });
    });
    this.port = (this.server.address() as AddressInfo).port;
    return this;
  }

  // stop closes the listener and every open connection, so a test can restart the server on the same port.
  async stop(): Promise<void> {
    for (const socket of this.sockets) socket.destroy();
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
  }

  // restart stops and starts on the same port: the "server restart" the replay tests need.
  async restart(): Promise<void> {
    const port = this.port;
    await this.stop();
    this.server = this.build();
    await this.start(port, this.host);
  }

  // failNext answers the next requests to a path with the given statuses, in order, before normal routing.
  failNext(path: string, ...statuses: number[]): void {
    this.forced.set(path, [...(this.forced.get(path) ?? []), ...statuses]);
  }

  get sseClientCount(): number {
    return this.sseClients.size;
  }

  // publish appends an event to the log and sends it to every subscriber. Multi-line data becomes several
  // data: lines.
  publish(event: string, data: string, id = this.nextEventId++): StubEvent {
    const entry = { id, event, data };
    this.events.push(entry);
    for (const client of this.sseClients) client.write(frame(entry));
    return entry;
  }

  // writeRaw sends bytes to every subscriber as is (partial fields, CRLF, a BOM, comments).
  writeRaw(text: string): void {
    for (const client of this.sseClients) client.write(text);
  }

  // dropSse destroys every subscriber connection without ending the response (a dropped connection).
  dropSse(): void {
    for (const client of this.sseClients) client.socket?.destroy();
  }

  // reset forgets recorded requests and forced answers and restores the defaults between tests.
  reset(): void {
    this.requests.length = 0;
    this.forced.clear();
    this.items = new Map([['a', { id: 'a', name: 'alpha', version: 3 }]]);
    this.pageOffsets.clear();
    this.validToken = VALID_TOKEN;
    this.retryAfterSeconds = 2;
    this.events.length = 0;
    this.nextEventId = 1;
    this.sseRetryMs = undefined;
    this.sseHeartbeatMs = 0;
    this.sseRequireToken = false;
    this.sseContentType = 'text/event-stream';
  }

  seedItems(count: number): void {
    this.items.clear();
    this.pageOffsets.clear();
    for (let index = 0; index < count; index += 1) {
      const id = `item-${index}`;
      this.items.set(id, { id, name: `item ${index}`, version: 1 });
    }
  }

  last(): RecordedRequest {
    const request = this.requests.at(-1);
    if (!request) throw new Error('the stub received no request');
    return request;
  }

  count(path: string): number {
    return this.requests.filter((r) => r.path === path).length;
  }

  private cors(req: IncomingMessage): Record<string, string> {
    const origin = req.headers.origin;
    return {
      'access-control-allow-origin': origin ?? '*',
      'access-control-allow-headers': 'authorization, content-type, if-none-match, last-event-id, x-csrf-token',
      'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'access-control-expose-headers': 'etag, retry-after, x-request-id',
      'access-control-allow-credentials': 'true',
      vary: 'Origin',
    };
  }

  private json(req: IncomingMessage, res: ServerResponse, status: number, body: unknown, extra: Record<string, string> = {}) {
    res.writeHead(status, { 'content-type': 'application/json', 'x-request-id': `req-${++this.requestCounter}`, ...this.cors(req), ...extra });
    res.end(JSON.stringify(body));
  }

  private fail(req: IncomingMessage, res: ServerResponse, status: number, currentVersion?: number) {
    const known = PROBLEM_BY_STATUS[status] ?? PROBLEM_BY_STATUS[500];
    const id = `req-${++this.requestCounter}`;
    const instance = new URL(req.url ?? '/', this.url).pathname;
    const body: ProblemBody = {
      type: problemType(known.code),
      title: known.title,
      status,
      detail: known.detail,
      instance,
      code: known.code,
      correlation_id: id,
      ...(currentVersion === undefined ? {} : { current_version: String(currentVersion) }),
    };
    const headers: Record<string, string> = { 'cache-control': 'no-store' };
    if (status === 401) headers['www-authenticate'] = 'Bearer';
    if (status === 429) headers['retry-after'] = String(this.retryAfterSeconds ?? 0);
    res.writeHead(status, { 'content-type': 'application/problem+json', 'x-request-id': id, ...this.cors(req), ...headers });
    res.end(JSON.stringify(body));
  }

  protected async handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', this.url);
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks).toString('utf8');
    const method = req.method ?? 'GET';
    this.requests.push({ method, path: url.pathname, query: url.searchParams, headers: req.headers, body });

    if (method === 'OPTIONS') {
      res.writeHead(204, { ...this.cors(req), 'access-control-max-age': '600' });
      res.end();
      return;
    }

    const path = url.pathname;
    const routeExists = STUB_ROUTE_INVENTORY.some((route) => route.method === method && new RegExp(`^${route.path.replace(/\{[^}]+\}/g, '[^/]+')}$`).test(path));
    if (!routeExists) return this.fail(req, res, 404);
    const forced = this.forced.get(path)?.shift();
    if (forced !== undefined) return this.fail(req, res, forced);
    if (path === '/api/v1/items' && method === 'GET') {
      const supportedQueryParameters = new Set(['page_size', 'page_token', 'filter', 'order_by']);
      if ([...url.searchParams.keys()].some((name) => !supportedQueryParameters.has(name))) return this.fail(req, res, 400);
      const requestedSize = Number(url.searchParams.get('page_size') ?? 50);
      if (!Number.isInteger(requestedSize) || requestedSize < 0) return this.fail(req, res, 400);
      const pageSize = requestedSize === 0 ? 50 : Math.min(requestedSize, 200);
      const token = url.searchParams.get('page_token') ?? '';
      if (token.length > 4096) return this.fail(req, res, 400);
      const filter = url.searchParams.get('filter') ?? '';
      const filterMatch = filter ? /^name=(.+)$/.exec(filter) : undefined;
      if (filter.length > 4096 || (filter && !filterMatch)) return this.fail(req, res, 400);
      const orderBy = url.searchParams.get('order_by') ?? '';
      const orderMatch = orderBy ? /^(id|name) (asc|desc)$/.exec(orderBy) : undefined;
      if (orderBy.length > 512 || (orderBy && !orderMatch)) return this.fail(req, res, 400);
      const page = token ? this.pageOffsets.get(token) : undefined;
      if (token && (!page || page.filter !== filter || page.orderBy !== orderBy)) return this.fail(req, res, 400);
      const offset = page?.offset ?? 0;
      let rows = [...this.items.values()];
      if (filterMatch) rows = rows.filter((row) => row.name === filterMatch[1]);
      if (orderMatch) {
        const [, field, direction] = orderMatch;
        rows.sort((left, right) => {
          const compared = left[field as 'id' | 'name'].localeCompare(right[field as 'id' | 'name']);
          return direction === 'desc' ? -compared : compared;
        });
      }
      const items = rows.slice(offset, offset + pageSize);
      const nextOffset = offset + items.length;
      let next_page_token = '';
      if (nextOffset < rows.length) {
        const cursor = createHash('sha256')
          .update(JSON.stringify([nextOffset, filter, orderBy]))
          .digest('hex')
          .slice(0, 24);
        next_page_token = `cursor-${cursor}`;
        this.pageOffsets.set(next_page_token, { offset: nextOffset, filter, orderBy });
      }
      const pageBody = { items, next_page_token };
      const etag = `"${createHash('sha256')
        .update(JSON.stringify({ rows, ...pageBody }))
        .digest('hex')}"`;
      const headers = { 'cache-control': 'private, no-cache, must-revalidate', etag };
      if (matchesIfNoneMatch(req.headers['if-none-match'], etag)) {
        res.writeHead(304, { 'x-request-id': `req-${++this.requestCounter}`, ...this.cors(req), ...headers });
        res.end();
        return;
      }
      return this.json(req, res, 200, pageBody, headers);
    }
    if (path === '/api/v1/items' && method === 'POST') {
      const parsed = safeJson(body) as { name?: unknown } | undefined;
      if (typeof parsed?.name !== 'string' || parsed.name.length === 0) return this.fail(req, res, 422);
      const item = { id: `n${this.items.size}`, name: parsed.name, version: 1 };
      this.items.set(item.id, item);
      return this.json(req, res, 201, item, { 'cache-control': 'no-store' });
    }
    const put = /^\/api\/v1\/items\/([^/]+)$/.exec(path);
    if (put && method === 'PUT') {
      const current = this.items.get(decodeURIComponent(put[1]));
      if (!current) return this.fail(req, res, 404);
      const parsed = safeJson(body) as { name?: unknown; version?: unknown } | undefined;
      if (typeof parsed?.name !== 'string' || parsed.name.length === 0 || typeof parsed.version !== 'number' || !Number.isInteger(parsed.version)) {
        return this.fail(req, res, 422);
      }
      if (parsed.version !== current.version) return this.fail(req, res, 409, current.version);
      current.name = parsed.name;
      current.version += 1;
      return this.json(req, res, 200, current, { 'cache-control': 'private, no-cache, must-revalidate' });
    }
    if (path === '/api/v1/probes/empty') {
      res.writeHead(204, { ...this.cors(req), 'cache-control': 'no-store' });
      res.end();
      return;
    }
    if (path === '/api/v1/sessions/current') {
      if (req.headers.authorization !== `Bearer ${this.validToken}`) return this.fail(req, res, 401);
      return this.json(req, res, 200, method === 'POST' ? { subject: 'tester', body } : { subject: 'tester' }, { 'cache-control': 'no-store' });
    }
    const status = /^\/api\/v1\/statuses\/(\d{3})$/.exec(path);
    if (status) {
      const code = Number(status[1]);
      return code >= 400 ? this.fail(req, res, code) : this.json(req, res, code, { ok: true }, { 'cache-control': 'no-store' });
    }
    if (path === '/api/v1/events') {
      if (this.sseRequireToken && req.headers.authorization !== `Bearer ${this.validToken}`) return this.fail(req, res, 401);
      res.writeHead(200, { 'content-type': this.sseContentType, 'cache-control': 'no-store', ...this.cors(req) });
      res.write(this.sseRetryMs === undefined ? ': connected\n\n' : `retry: ${this.sseRetryMs}\n\n`);
      const last = Number(req.headers['last-event-id'] ?? 0);
      for (const entry of this.events) if (entry.id > last) res.write(frame(entry));
      this.sseClients.add(res);
      const beat = this.sseHeartbeatMs > 0 ? setInterval(() => res.write(': heartbeat\n\n'), this.sseHeartbeatMs) : undefined;
      res.on('close', () => {
        clearInterval(beat);
        this.sseClients.delete(res);
      });
      return new Promise<void>((resolve) => res.on('close', resolve));
    }
    if (path === '/api/v1/probes/slow') {
      const ms = Number(url.searchParams.get('ms') ?? 1000);
      await new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, ms);
        req.on('close', () => {
          clearTimeout(timer);
          resolve();
        });
        res.on('close', () => {
          clearTimeout(timer);
          resolve();
        });
      });
      if (res.writableEnded || res.destroyed) return;
      return this.json(req, res, 200, { items: [], next_page_token: '' }, { 'cache-control': 'no-store' });
    }
    if (path === '/api/v1/probes/echo') {
      res.setHeader('set-cookie', 'session=stub; Path=/; HttpOnly');
      return this.json(
        req,
        res,
        200,
        { method, authorization: req.headers.authorization ?? null, cookie: req.headers.cookie ?? null, origin: req.headers.origin ?? null, body },
        { 'cache-control': 'no-store' },
      );
    }
    return this.fail(req, res, 404);
  }
}

function matchesIfNoneMatch(value: string | string[] | undefined, etag: string): boolean {
  if (!value) return false;
  return (Array.isArray(value) ? value : [value]).some((header) =>
    header.split(',').some((candidate) => {
      const tag = candidate.trim();
      return tag === '*' || tag.replace(/^W\//, '') === etag;
    }),
  );
}

function frame(entry: StubEvent): string {
  const data = entry.data
    .split('\n')
    .map((line) => `data: ${line}`)
    .join('\n');
  return `id: ${entry.id}\nevent: ${entry.event}\n${data}\n\n`;
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export async function startStub(): Promise<StubServer> {
  return new StubServer().start();
}
