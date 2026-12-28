#!/usr/bin/env node
// serve-static: a dependency-free static file server for the built catalog (Playwright's webServer).
// Products run it as `rice-ui-serve-static FOLDER PORT`; port 0 takes a free one and prints it.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve } from 'node:path';

const root = resolve(process.argv[2] ?? 'storybook-static');
const port = Number(process.argv[3] ?? 6007);
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.map': 'application/json',
};

createServer((req, res) => {
  let path;
  try {
    path = normalize(decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname));
  } catch {
    return void res.writeHead(400).end('invalid request path');
  }
  let file = join(root, path);
  if (!file.startsWith(root)) return void res.writeHead(403).end();
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html');
  if (!existsSync(file)) return void res.writeHead(404).end('not found');
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  const stream = createReadStream(file);
  res.once('close', () => stream.destroy());
  stream.once('error', () => {
    if (res.headersSent) res.destroy();
    else res.writeHead(500).end('file read failed');
  });
  stream.pipe(res);
}).listen(port, '127.0.0.1', function () {
  console.log(`serving ${root} on http://127.0.0.1:${this.address().port}`);
});
