import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.woff2': 'font/woff2',
};

export async function startStub({ port = 0, assets = resolve(root, 'dist-web') } = {}) {
  let rows = [{ id: 'before', name: 'Loaded from product API' }];
  const streams = new Set();
  const server = createServer((request, response) => {
    const url = new URL(request.url, 'http://localhost');
    if (request.method === 'GET' && url.pathname === '/api/v1/items') {
      response.writeHead(200, {
        'content-type': 'application/json',
        'cache-control': 'no-store',
      });
      response.end(JSON.stringify(rows));
    } else if (request.method === 'GET' && url.pathname === '/api/v1/events') {
      response.writeHead(200, {
        'content-type': 'text/event-stream',
        'cache-control': 'no-store',
      });
      response.write(': connected\n\n');
      streams.add(response);
      request.on('close', () => streams.delete(response));
    } else if (request.method === 'POST' && url.pathname === '/api/v1/fixture/change') {
      rows = [{ id: 'after', name: 'Updated through product SSE' }];
      for (const stream of streams) stream.write('id: 1\nevent: items-changed\ndata: {}\n\n');
      response.writeHead(204);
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
