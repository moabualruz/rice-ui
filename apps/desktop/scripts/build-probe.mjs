// build-probe.mjs: bundle probe/probe.ts (with @moabualruz/rice-ui-core's built dist) into the catalog output as
// probe.js and write probe.html next to it. Run after `build-storybook`; the Tauri shell serves the folder.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const dist = resolve(here, '../../../packages/web/storybook-static');
mkdirSync(dist, { recursive: true });
for (const [name, source] of [
  ['probe', 'probe'],
  ['auth-probe', 'auth'],
  ['oidc-probe', 'oidc'],
]) {
  await build({
    entryPoints: [join(here, `../probe/${source}.ts`)],
    bundle: true,
    format: 'iife',
    target: 'es2022',
    platform: 'browser',
    outfile: join(dist, `${name}.js`),
    logLevel: 'info',
  });
  writeFileSync(
    join(dist, `${name}.html`),
    `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><title>${name}</title></head><body><pre id="out" style="font:16px monospace;white-space:pre-wrap">probe running</pre><script src="${name}.js"></script></body></html>\n`,
  );
}
console.log(`probe written to ${dist}`);
