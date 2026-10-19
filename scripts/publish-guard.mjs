// publish-guard.mjs: the accidental-publish guard of the four packages (ticket rice-ui-v1/06). Each package runs it
// as `prepublishOnly`, so `npm publish` from a package directory fails unless the operator sets RICE_UI_PUBLISH=1
// on purpose. It replaces `"private": true`, which npm refuses to publish at all and so could not be lifted for the
// one authorized publish of ticket 12. Nothing here talks to a registry.
import { spawnSync } from 'node:child_process';

if (process.env.RICE_UI_PUBLISH !== '1') {
  console.error('publish-guard: refusing to publish. Set RICE_UI_PUBLISH=1 only for an authorized publish (ticket rice-ui-v1/12).');
  process.exit(1);
}
// The manifests name no registry (a private address does not belong in a published artifact), so the target is the operator's. npm sends a scoped
// package to the registry mapped for its scope before the default one, and hands the script only some of the settings (not NPM_CONFIG_REGISTRY),
// so the guard asks npm for both values the way the publish will read them and checks the one that receives the package: it must be the private
// npm-hosted repository (never npmjs, an unset registry, which npm defaults to npmjs, or the read-only group) and, when RICE_UI_PUBLISH_REGISTRY
// names the operator's registry, exactly that one.
const npmEntry = /\.[cm]?js$/i.test(process.env.npm_execpath ?? '') ? process.env.npm_execpath : null;
const npmConfig = (key) => {
  const args = ['config', 'get', key, '--workspaces=false'];
  const run = npmEntry ? spawnSync(process.execPath, [npmEntry, ...args], { encoding: 'utf8' }) : spawnSync('npm', args, { encoding: 'utf8' });
  const value = run.status === 0 ? run.stdout.trim() : '';
  return value === 'undefined' || value === 'null' ? '' : value;
};
const normal = (value) => (URL.canParse(value) ? `${new URL(value).origin}${new URL(value).pathname.replace(/\/?$/, '/')}` : '');
const target = npmConfig('@moabualruz:registry') || npmConfig('registry');
const url = URL.canParse(target) ? new URL(target) : null;
const operator = process.env.RICE_UI_PUBLISH_REGISTRY ?? '';
const public_ = url && /(?:^|\.)(?:npmjs\.(?:org|com)|yarnpkg\.com)\.?$/i.test(url.hostname);
if (!url || !/^https?:$/.test(url.protocol) || public_ || url.pathname.replace(/\/?$/, '/') !== '/repository/npm-hosted/' || (operator && normal(operator) !== normal(target))) {
  console.error(
    'publish-guard: refusing to publish: the registry is not the private npm-hosted registry (npmjs, unset, the group or another registry receives it). Publish with --registry <the private npm-hosted registry> or NPM_CONFIG_REGISTRY set to it, with no other @moabualruz:registry mapping.',
  );
  process.exit(1);
}
console.log('publish-guard: RICE_UI_PUBLISH=1, publish allowed');
