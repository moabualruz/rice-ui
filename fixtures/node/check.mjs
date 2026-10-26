// Node consumer of the packed core tarball: ESM import, a request against a throwaway local server with a Bearer
// token, the SSE subscriber against a local event stream, and the declaration files under node16 resolution.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';

import { ApiError, createProductClient, subscribe } from '@moabualruz/rice-ui-core';

const server = createServer((req, res) => {
  if (req.url === '/api/v1/items') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ items: [{ id: 'a' }], auth: req.headers.authorization ?? null }));
  } else if (req.url === '/api/v1/events') {
    res.writeHead(200, { 'content-type': 'text/event-stream' });
    res.write('id: 1\nevent: tick\ndata: {"n":1}\n\n');
  } else {
    res.writeHead(404, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ class: 'not-found', code: 'resource.not_found', message: 'no such resource', correlation_id: 'x' }));
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const client = createProductClient({ baseUrl: base, getToken: () => 'fixture-token' });
const { data } = await client.GET('/api/v1/items');
assert.equal(data.auth, 'Bearer fixture-token');
assert.equal(data.items.length, 1);
assert.equal(typeof ApiError, 'function');

const events = [];
const sub = subscribe(`${base}/api/v1/events`, { getToken: () => 'fixture-token', onEvent: (e) => events.push(e) });
for (let i = 0; i < 100 && events.length === 0; i++) await new Promise((r) => setTimeout(r, 20));
sub.close();
server.closeAllConnections();
server.close();
assert.equal(events.length, 1);
assert.deepEqual({ id: events[0].id, event: events[0].event, data: events[0].data }, { id: '1', event: 'tick', data: '{"n":1}' });
console.log('node fixture: client and subscriber work from the packed tarball');

const tsc = spawnSync('npx', ['tsc', '--noEmit', '-p', 'tsconfig.json'], { encoding: 'utf8' });
assert.equal(tsc.status, 0, `tsc under module node16 failed:\n${tsc.stdout}${tsc.stderr}`);
console.log('node fixture: declaration files resolve under module node16');
