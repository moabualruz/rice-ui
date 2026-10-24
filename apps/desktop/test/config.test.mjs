import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const desktop = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tauri = join(desktop, 'src-tauri');
const config = JSON.parse(readFileSync(join(tauri, 'tauri.conf.json'), 'utf8'));
const frontend = resolve(tauri, config.build.frontendDist);
const web = resolve(desktop, '../../packages/web');
const built = existsSync(frontend) && statSync(frontend).isDirectory();

test('the desktop shell packages the web catalog build output and nothing else', () => {
  assert.equal(frontend, join(web, 'storybook-static'));
  const outputFlag = /storybook build -o (\S+)/.exec(JSON.parse(readFileSync(join(web, 'package.json'), 'utf8')).scripts['build-storybook']);
  assert.equal(outputFlag?.[1], 'storybook-static');
});

test('the shell declares one window, an installer identity and the bundle icons it ships', () => {
  assert.equal(config.app.windows.length, 1);
  assert.match(config.identifier, /^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/);
  assert.equal(config.bundle.active, true);
  for (const icon of config.bundle.icon) assert.ok(existsSync(join(tauri, icon)), `${icon} is missing`);
});

test('the packaged frontend serves the catalog entry points', { skip: built ? false : 'run npm run catalog first to build the packaged frontend' }, () => {
  for (const entry of ['index.html', 'iframe.html']) assert.ok(statSync(join(frontend, entry)).size > 0, `${entry} is empty`);
});
