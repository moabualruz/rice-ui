import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
export const ADOPTION_HTTP_MOUNTS = [
  { method: 'GET', path: '/api/v1/items', transport: 'http', scope: 'normal' },
  { method: 'GET', path: '/api/v1/events', transport: 'sse', scope: 'normal' },
  { method: 'POST', path: '/api/v1/fixture/change', transport: 'http', scope: 'fixture-only', reason: 'test control endpoint triggers an SSE update' },
];
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
};

export async function startStub({ port = 0, assets = resolve(root, 'dist-web') } = {}) {
  let rows = [
    { id: 'before', name: 'Loaded from product API' },
    { id: 'second', name: 'Second product item' },
  ];
  let collectionRevision = 0;
  const pageTokens = new Map();
  const tokenIndex = new Map();
  const streams = new Set();
  const server = createServer((request, response) => {
    const url = new URL(request.url, `http://${request.headers.host ?? '127.0.0.1'}`);
    if (request.method === ADOPTION_HTTP_MOUNTS[0].method && url.pathname === ADOPTION_HTTP_MOUNTS[0].path) {
      const invalid = (code) => {
        const title = code === 'invalid-page-token' ? 'Invalid page token' : 'Invalid argument';
        const problem = {
          type: `https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/${code}.md`,
          title,
          status: 400,
          detail: title,
          instance: url.pathname,
          code,
          correlation_id: 'adoption-fixture',
        };
        response.writeHead(400, { 'content-type': 'application/problem+json', 'cache-control': 'no-store' });
        response.end(JSON.stringify(problem));
      };
      const allowed = new Set(['page_size', 'page_token', 'filter', 'order_by']);
      if ([...url.searchParams.keys()].some((key) => !allowed.has(key))) return invalid('invalid-argument');
      const rawSize = url.searchParams.get('page_size');
      const requestedSize = rawSize === null ? 50 : /^\d+$/.test(rawSize) ? Number(rawSize) : NaN;
      if (!Number.isInteger(requestedSize) || requestedSize < 0) return invalid('invalid-argument');
      const pageSize = requestedSize === 0 ? 50 : Math.min(requestedSize, 200);
      const filterText = url.searchParams.get('filter') ?? '';
      const orderText = url.searchParams.get('order_by') ?? '';
      const token = url.searchParams.get('page_token') ?? '';
      if (Buffer.byteLength(filterText, 'utf8') > 4096 || Buffer.byteLength(orderText, 'utf8') > 512 || Buffer.byteLength(token, 'utf8') > 4096) {
        return invalid(token ? 'invalid-page-token' : 'invalid-argument');
      }
      let filter;
      if (filterText) {
        const match = /^name\s*(=|!=)\s*("(?:\\.|[^"\\])*")$/.exec(filterText.trim());
        if (!match) return invalid('invalid-argument');
        try {
          filter = { operator: match[1], value: JSON.parse(match[2]) };
        } catch {
          return invalid('invalid-argument');
        }
      }
      const order = [];
      const seen = new Set();
      for (const term of orderText ? orderText.split(',') : ['id']) {
        const match = /^(id|name)(?:\s+(asc|desc))?$/.exec(term.trim());
        if (!match || seen.has(match[1]) || order.length === 3) return invalid('invalid-argument');
        seen.add(match[1]);
        order.push({ field: match[1], direction: match[2] ?? 'asc' });
      }
      if (!seen.has('id')) order.push({ field: 'id', direction: 'asc' });
      const normalizedFilter = JSON.stringify(filter ?? null);
      const normalizedOrder = JSON.stringify(order);
      const cursor = token ? pageTokens.get(token) : undefined;
      if (
        token &&
        (!cursor || cursor.revision !== collectionRevision || cursor.filter !== normalizedFilter || cursor.order !== normalizedOrder || cursor.expiresAt <= Date.now())
      ) {
        return invalid('invalid-page-token');
      }
      const selectedRows = rows
        .filter((row) => !filter || (filter.operator === '=' ? row.name === filter.value : row.name !== filter.value))
        .toSorted((left, right) => {
          for (const { field, direction } of order) {
            const compared = left[field] < right[field] ? -1 : left[field] > right[field] ? 1 : 0;
            if (compared) return direction === 'desc' ? -compared : compared;
          }
          return 0;
        });
      if (cursor && !selectedRows.some((row) => row.id === cursor.boundary)) return invalid('invalid-page-token');
      const start = cursor ? selectedRows.findIndex((row) => row.id === cursor.boundary) + 1 : 0;
      const items = selectedRows.slice(start, start + pageSize);
      let next_page_token = '';
      if (start + items.length < selectedRows.length) {
        const boundary = items.at(-1).id;
        const key = JSON.stringify([collectionRevision, normalizedFilter, normalizedOrder, boundary]);
        const previous = tokenIndex.get(key);
        const known = previous ? pageTokens.get(previous) : undefined;
        if (known?.expiresAt > Date.now()) next_page_token = previous;
        else {
          next_page_token = `p1.${randomBytes(32).toString('base64url')}`;
          const next = { boundary, revision: collectionRevision, filter: normalizedFilter, order: normalizedOrder, expiresAt: Date.now() + 15 * 60 * 1000 };
          pageTokens.set(next_page_token, next);
          tokenIndex.set(key, next_page_token);
        }
      }
      const body = { items, next_page_token };
      const etag = `"${createHash('sha256').update(JSON.stringify(body)).digest('hex')}"`;
      const headers = { 'content-type': 'application/json', 'cache-control': 'public, max-age=0, must-revalidate', etag };
      if (next_page_token) {
        const next = new URL(url);
        next.searchParams.set('page_token', next_page_token);
        headers.link = `<${next.href}>; rel="next"`;
      }
      const validator = request.headers['if-none-match'];
      if (validator?.split(',').some((candidate) => ['*', etag, `W/${etag}`].includes(candidate.trim()))) {
        response.writeHead(304, { 'cache-control': headers['cache-control'], etag, ...(headers.link ? { link: headers.link } : {}) });
        response.end();
        return;
      }
      response.writeHead(200, headers);
      response.end(JSON.stringify(body));
    } else if (request.method === ADOPTION_HTTP_MOUNTS[1].method && url.pathname === ADOPTION_HTTP_MOUNTS[1].path) {
      response.writeHead(200, {
        'content-type': 'text/event-stream',
        'cache-control': 'no-store',
      });
      response.write(': connected\n\n');
      streams.add(response);
      request.on('close', () => streams.delete(response));
    } else if (request.method === ADOPTION_HTTP_MOUNTS[2].method && url.pathname === ADOPTION_HTTP_MOUNTS[2].path) {
      rows = [{ id: 'after', name: 'Updated through product SSE' }];
      collectionRevision += 1;
      for (const stream of streams) stream.write('id: 1\nevent: items-changed\ndata: {}\n\n');
      response.writeHead(204, { 'cache-control': 'no-store' });
      response.end();
    } else if (request.method === 'GET') {
      try {
        const path = resolve(assets, `.${decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)}`);
        if (!path.startsWith(`${assets}${sep}`)) throw new Error('path outside assets');
        const bytes = readFileSync(path);
        response.writeHead(200, {
          'content-type': mime[extname(path)] ?? 'application/octet-stream',
        });
        response.end(bytes);
      } catch {
        response.writeHead(404);
        response.end();
      }
    } else {
      response.writeHead(405);
      response.end();
    }
  });
  await new Promise((accept, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', accept);
  });
  return {
    url: `http://127.0.0.1:${server.address().port}`,
    close: () =>
      new Promise((accept) => {
        for (const stream of streams) stream.end();
        server.close(accept);
        server.closeAllConnections();
      }),
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const stub = await startStub({ port: Number(process.env.PORT ?? 4187) });
  console.log(`adoption fixture stub: ${stub.url}`);
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => void stub.close());
}
