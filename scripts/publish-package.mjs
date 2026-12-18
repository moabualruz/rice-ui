// publish-package.mjs: the supported way to publish one of the published packages. The manifests name no registry, and npm sends a scoped package to a
// --@scope:registry flag before any setting a lifecycle script can read, so a guard inside npm cannot see where a raw `npm publish` would go. This
// wrapper takes no npm flags: it pins the registry and the scope mapping itself, from RICE_UI_PUBLISH_REGISTRY (the private npm-hosted registry),
// and hands the same value to publish-guard.mjs, which refuses a publish that did not come from here.
//
// Run `just release-nexus-check` on the publishing machine before publishing any package.
//
//   RICE_UI_PUBLISH=1 RICE_UI_PUBLISH_REGISTRY=<private npm-hosted registry> node scripts/publish-package.mjs <tokens|core|web|native|editors> [--dry-run]
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalRegistry, publishTargetError } from './publish-target.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const PACKAGES = ['tokens', 'core', 'web', 'native', 'editors'];
const [name, ...rest] = process.argv.slice(2);
const dryRun = rest.length === 1 && rest[0] === '--dry-run';
if (!PACKAGES.includes(name) || (rest.length > 0 && !dryRun)) {
  console.error(`usage: RICE_UI_PUBLISH=1 RICE_UI_PUBLISH_REGISTRY=<private npm-hosted registry> node scripts/publish-package.mjs <${PACKAGES.join('|')}> [--dry-run]`);
  process.exit(2);
}
const problem = publishTargetError(process.env.RICE_UI_PUBLISH_REGISTRY ?? '');
if (problem) {
  console.error(`publish-package: refusing to publish: ${problem}. Set RICE_UI_PUBLISH_REGISTRY to the private npm-hosted registry.`);
  process.exit(1);
}
const target = normalRegistry(process.env.RICE_UI_PUBLISH_REGISTRY);
const flags = ['publish', '--ignore-scripts=false', `--registry=${target}`, `--@moabualruz:registry=${target}`, ...(dryRun ? ['--dry-run'] : [])];
const result = spawnSync('npm', flags, { cwd: join(root, 'packages', name), env: { ...process.env, RICE_UI_PUBLISH_TARGET: target }, stdio: 'inherit' });
process.exit(result.status ?? 1);
