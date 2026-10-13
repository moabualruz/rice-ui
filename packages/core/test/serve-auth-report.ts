import { createServer } from 'node:http';

const port = Number(process.env.PORT ?? 8788);
const origins = new Set(['tauri://localhost', 'http://tauri.localhost', 'https://tauri.localhost']);
const fields = ['absent', 'stored', 'replaced', 'cleared', 'idempotent', 'invalidAccount', 'ok'];
const server = createServer(async (request, response) => {
  const origin = request.headers.origin ?? '';
  if (!origins.has(origin) && request.url !== '/health') {
    response.writeHead(403).end();
    return;
  }
  if (origins.has(origin)) {
    response.setHeader('access-control-allow-origin', origin);
    response.setHeader('access-control-allow-methods', 'POST, OPTIONS');
    response.setHeader('access-control-allow-headers', 'content-type');
    response.setHeader('vary', 'Origin');
  }
  if (request.method === 'OPTIONS') {
    response.writeHead(204).end();
    return;
  }
  if (request.url === '/health') {
    response.writeHead(204).end();
    return;
  }
  if (request.method !== 'POST' || request.url !== '/report') {
    response.writeHead(404).end();
    return;
  }
  let body = '';
  try {
    for await (const chunk of request) {
      body += chunk;
      if (body.length > 512) throw new Error('invalid report');
    }
    const report: unknown = JSON.parse(body);
    if (
      !report ||
      typeof report !== 'object' ||
      Object.keys(report).length !== fields.length ||
      !fields.every((key) => typeof (report as Record<string, unknown>)[key] === 'boolean')
    ) {
      throw new Error('invalid report');
    }
    console.log(`auth report: ${JSON.stringify(report)} origin=${origin}`);
    response.writeHead(204).end();
  } catch {
    response.writeHead(400).end();
  }
});
server.listen(port, '127.0.0.1', () => console.log(`auth report server ready port=${port}`));
for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    server.closeAllConnections();
    server.close();
  });
}
