// Node consumer of the packed core and tokens tarballs: the static skin command, ESM import, a request against a throwaway local server with a Bearer
// token, the SSE subscriber against a local event stream, and the declaration files under node16 resolution.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseNameFilter } from '../shared/name-filter.mjs';

export const NODE_HTTP_MOUNTS = [
  { method: 'GET', path: '/api/v1/items', transport: 'http', scope: 'normal' },
  { method: 'GET', path: '/api/v1/events', transport: 'sse', scope: 'normal' },
];

// The static skins are for sites that install nothing else: the command of the packed package writes one sheet per skin.
function checkStaticSkins() {
  const out = mkdtempSync(join(tmpdir(), 'rice-static-'));
  try {
    for (const skin of ['aurora', 'docs-aqua', 'atlas', 'graphite']) {
      const result = spawnSync(process.execPath, ['node_modules/@moabualruz/rice-ui-tokens/dist/cli.js', 'static', skin, '--out', out], { encoding: 'utf8' });
      assert.equal(result.status, 0, result.stderr);
      assert.ok(readFileSync(join(out, `${skin}.static.css`), 'utf8').startsWith(`/*! Rice UI static skin: ${skin}.`));
    }
    assert.equal(readdirSync(out).length, 4);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
  console.log('node fixture: the packed rice-tokens writes the four static skins');
}

async function main() {
  checkStaticSkins();
  const { ApiError, createProductClient, subscribe } = await import('@moabualruz/rice-ui-core');
  let authorization;
  const server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === NODE_HTTP_MOUNTS[0].method && url.pathname === NODE_HTTP_MOUNTS[0].path) {
      const invalid = (code) => {
        const title = code === 'invalid-page-token' ? 'Invalid page token' : 'Invalid argument';
        res.writeHead(400, { 'content-type': 'application/problem+json', 'cache-control': 'no-store' });
        res.end(
          JSON.stringify({
            type: `https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/${code}.md`,
            title,
            status: 400,
            detail: title,
            instance: url.pathname,
            code,
            correlation_id: 'node-fixture',
          }),
        );
      };
      const allowed = new Set(['page_size', 'page_token', 'filter', 'order_by']);
      if ([...url.searchParams.keys()].some((key) => !allowed.has(key))) return invalid('invalid-argument');
      const rawSize = url.searchParams.get('page_size');
      const requestedSize = rawSize === null ? 50 : /^\d+$/.test(rawSize) ? Number(rawSize) : NaN;
      if (!Number.isInteger(requestedSize) || requestedSize < 0) return invalid('invalid-argument');
      if (Buffer.byteLength(url.searchParams.get('page_token') ?? '', 'utf8') > 4096) return invalid('invalid-page-token');
      if (url.searchParams.get('page_token')) return invalid('invalid-page-token');
      const filterText = url.searchParams.get('filter') ?? '';
      const orderText = url.searchParams.get('order_by') ?? '';
      if (Buffer.byteLength(filterText, 'utf8') > 4096 || Buffer.byteLength(orderText, 'utf8') > 512) return invalid('invalid-argument');
      const nameFilter = parseNameFilter(filterText);
      if (!nameFilter) return invalid('invalid-argument');
      const terms = orderText ? orderText.split(',') : ['id'];
      const order = new Set();
      for (const term of terms) {
        const match = /^(id|name)(?:\s+(asc|desc))?$/.exec(term.trim());
        if (!match || order.has(match[1]) || terms.length > 3) return invalid('invalid-argument');
        order.add(match[1]);
      }
      const items = [{ id: 'a', name: 'alpha', version: 1 }].filter((item) =>
        nameFilter.every(({ operator, value }) => (operator === '=' ? item.name === value : item.name !== value)),
      );
      const body = { items, next_page_token: '' };
      const etag = `"${createHash('sha256').update(JSON.stringify(body)).digest('hex')}"`;
      authorization = req.headers.authorization ?? null;
      const cacheControl = 'private, no-cache, must-revalidate';
      if (req.headers['if-none-match']?.split(',').some((candidate) => ['*', etag, `W/${etag}`].includes(candidate.trim()))) {
        res.writeHead(304, { 'cache-control': cacheControl, etag });
        res.end();
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json', 'cache-control': cacheControl, etag });
      res.end(JSON.stringify(body));
    } else if (req.method === NODE_HTTP_MOUNTS[1].method && url.pathname === NODE_HTTP_MOUNTS[1].path) {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
      res.write('id: 1\nevent: tick\ndata: {"n":1}\n\n');
    } else {
      res.writeHead(404, { 'content-type': 'application/problem+json', 'cache-control': 'no-store' });
      res.end(
        JSON.stringify({
          type: 'https://github.com/moabualruz/rice-contracts/blob/main/docs/api/problems/not-found.md',
          title: 'Not found',
          status: 404,
          detail: 'The requested fixture route does not exist.',
          instance: url.pathname,
          code: 'not-found',
          correlation_id: 'node-fixture',
        }),
      );
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${server.address().port}`;

  try {
    const client = createProductClient({ baseUrl: base, getToken: () => 'fixture-token' });
    const { data } = await client.GET('/api/v1/items');
    assert.equal(authorization, 'Bearer fixture-token');
    assert.deepEqual(data, { items: [{ id: 'a', name: 'alpha', version: 1 }], next_page_token: '' });
    for (const filter of ['name != "beta" AND name != "alpha"', 'name != "alpha" AND name != "beta"']) {
      const filterUrl = new URL(`${base}/api/v1/items`);
      filterUrl.searchParams.set('filter', filter);
      const filtered = await fetch(filterUrl);
      assert.equal(filtered.status, 200);
      assert.deepEqual(await filtered.json(), { items: [], next_page_token: '' });
    }
    const paged = await fetch(`${base}/api/v1/items?page_size=1`);
    assert.deepEqual(await paged.json(), { items: [{ id: 'a', name: 'alpha', version: 1 }], next_page_token: '' });
    assert.equal(typeof ApiError, 'function');

    const events = [];
    const sub = subscribe(`${base}/api/v1/events`, { getToken: () => 'fixture-token', onEvent: (e) => events.push(e) });
    for (let i = 0; i < 100 && events.length === 0; i++) await new Promise((r) => setTimeout(r, 20));
    sub.close();
    assert.equal(events.length, 1);
    assert.deepEqual({ id: events[0].id, event: events[0].event, data: events[0].data }, { id: '1', event: 'tick', data: '{"n":1}' });
    console.log('node fixture: client and subscriber work from the packed tarball');

    const tsc = spawnSync('npx', ['tsc', '--noEmit', '-p', 'tsconfig.json'], { encoding: 'utf8' });
    assert.equal(tsc.status, 0, `tsc under module node16 failed:\n${tsc.stdout}${tsc.stderr}`);
    console.log('node fixture: declaration files resolve under module node16');
  } finally {
    server.closeAllConnections();
    await new Promise((accept) => server.close(accept));
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
