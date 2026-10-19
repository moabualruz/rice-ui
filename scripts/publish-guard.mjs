// publish-guard.mjs: the accidental-publish guard of the four packages (ticket rice-ui-v1/06). Each package runs it
// as `prepublishOnly`, so `npm publish` from a package directory fails unless the operator sets RICE_UI_PUBLISH=1
// on purpose. It replaces `"private": true`, which npm refuses to publish at all and so could not be lifted for the
// one authorized publish of ticket 12. Nothing here talks to a registry.
import { normalRegistry, publishTargetError } from './publish-target.mjs';

const refuse = (reason) => {
  console.error(`publish-guard: refusing to publish: ${reason}`);
  process.exit(1);
};
if (process.env.RICE_UI_PUBLISH !== '1') {
  console.error('publish-guard: refusing to publish. Set RICE_UI_PUBLISH=1 only for an authorized publish (ticket rice-ui-v1/12).');
  process.exit(1);
}
// The manifests name no registry (a private address does not belong in a published artifact). npm hands a lifecycle script neither a
// --@scope:registry flag nor NPM_CONFIG_REGISTRY, and the scope mapping outranks the default registry, so the guard cannot work out where a raw
// `npm publish` would go. It accepts only a publish that scripts/publish-package.mjs started: that wrapper takes no npm flags, pins the
// registry and the scope mapping to the private npm-hosted repository and passes the same value as RICE_UI_PUBLISH_TARGET.
const target = process.env.RICE_UI_PUBLISH_TARGET ?? '';
if (!target) refuse('publish through scripts/publish-package.mjs (npm run publish:package), which pins the registry and the scope mapping; a raw npm publish cannot be checked.');
const problem = publishTargetError(target, process.env.RICE_UI_PUBLISH_REGISTRY ?? '');
if (problem) refuse(`${problem}.`);
if (normalRegistry(process.env.npm_config_registry ?? '') !== normalRegistry(target)) refuse('the registry npm was given differs from RICE_UI_PUBLISH_TARGET.');
console.log('publish-guard: RICE_UI_PUBLISH=1, publish allowed');
