#!/usr/bin/env node
// serve-static: a dependency-free static file server for the built catalog (Playwright's webServer).
// Products run it as `rice-ui-serve-static FOLDER PORT`; port 0 takes a free one and prints it.
import { createReadStream, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

const root = resolve(process.argv[2] ?? 'storybook-static');
const rootPrefix = root.endsWith(sep) ? root : root + sep;
const realRoot = realpathSync(root);
const realRootPrefix = realRoot.endsWith(sep) ? realRoot : realRoot + sep;
const port = Number(process.argv[3] ?? 6007);
const isWithin = (candidate, base, prefix) => candidate === base || candidate.startsWith(prefix);
const resolveWithin = (target) => {
  const resolved = realpathSync(target);
  return isWithin(resolved, realRoot, realRootPrefix) ? resolved : null;
};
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
  if (!isWithin(file, root, rootPrefix)) return void res.writeHead(403).end();
  let realFile;
  try {
    realFile = resolveWithin(file);
    if (!realFile) return void res.writeHead(403).end();
    if (statSync(realFile).isDirectory()) {
      realFile = resolveWithin(join(realFile, 'index.html'));
      if (!realFile) return void res.writeHead(403).end();
    }
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') {
      return void res.writeHead(404).end('not found');
    }
    return void res.writeHead(500).end('file read failed');
  }
  res.writeHead(200, { 'content-type': types[extname(realFile)] ?? 'application/octet-stream' });
  const stream = createReadStream(realFile);
  res.once('close', () => stream.destroy());
  stream.once('error', () => {
    if (res.headersSent) res.destroy();
    else res.writeHead(500).end('file read failed');
  });
  stream.pipe(res);
}).listen(port, '127.0.0.1', function () {
  console.log(`serving ${root} on http://127.0.0.1:${this.address().port}`);
});
