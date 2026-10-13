// build-probe.mjs: bundle probe/probe.ts (with @moabualruz/rice-ui-core's built dist) into the catalog output as
// probe.js and write probe.html next to it. Run after `build-storybook`; the Tauri shell serves the folder.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const dist = resolve(here, '../../../packages/web/storybook-static');
mkdirSync(dist, { recursive: true });
const require = createRequire(import.meta.url);
writeFileSync(join(dist, 'probe-axe.min.js'), readFileSync(require.resolve('axe-core/axe.min.js')));
for (const [name, source] of [
  ['probe', 'probe'],
  ['auth-probe', 'auth'],
  ['oidc-probe', 'oidc'],
  ['accessibility-probe', 'accessibility'],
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
if (process.env.RICE_CONTRACTS_ROOT) {
  const root = resolve(process.env.RICE_CONTRACTS_ROOT);
  const expected = '8a2eee1f8da8fcf20c9689deab0dade7b7788a49';
  for (const file of ['tools/clientprobe/client.mjs', 'tools/clientprobe/package.json', 'tools/clientprobe/package-lock.json']) {
    const canonical = execFileSync('git', ['-C', root, 'show', `${expected}:${file}`]);
    if (!readFileSync(join(root, file)).equals(canonical)) throw new Error('family-client-source-revision');
  }
  const entry = join(root, 'tools/clientprobe/client.mjs');
  const require = createRequire(entry);
  if (JSON.parse(readFileSync(require.resolve('@microsoft/fetch-event-source/package.json'), 'utf8')).version !== '2.0.1') throw new Error('family-client-transport-version');
  await build({
    entryPoints: [entry],
    bundle: true,
    format: 'iife',
    target: 'es2022',
    platform: 'browser',
    outfile: join(dist, 'family15-client.js'),
  });
  await build({
    entryPoints: [join(here, '../probe/family-client.ts')],
    bundle: true,
    format: 'iife',
    target: 'es2022',
    platform: 'browser',
    outfile: join(dist, 'family-client.js'),
  });
  writeFileSync(
    join(dist, 'family-client.html'),
    '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Family client</title></head><body><pre id="out">Family client running</pre><script src="family15-client.js"></script><script src="family-client.js"></script></body></html>\n',
  );
  console.log(`family client bundled from ${expected}`);
}
console.log(`probe written to ${dist}`);
