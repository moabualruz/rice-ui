// publish-guard.mjs: the accidental-publish guard of the four packages (ticket rice-ui-v1/06). Each package runs it
// as `prepublishOnly`, so `npm publish` from a package directory fails unless the operator sets RICE_UI_PUBLISH=1
// on purpose. It replaces `"private": true`, which npm refuses to publish at all and so could not be lifted for the
// one authorized publish of ticket 12. Nothing here talks to a registry.
if (process.env.RICE_UI_PUBLISH !== '1') {
  console.error('publish-guard: refusing to publish. Set RICE_UI_PUBLISH=1 only for an authorized publish (ticket rice-ui-v1/12).');
  process.exit(1);
}
// The manifests name no registry (a private address does not belong in a published artifact), so the target is the operator's. npm hands
// the effective registry to this script; an unset one means npmjs, which a private package must never reach.
const registry = process.env.npm_config_registry ?? '';
if (!URL.canParse(registry) || /^registry\.(?:npmjs\.org|yarnpkg\.com)$/i.test(new URL(registry).hostname)) {
  console.error(
    'publish-guard: refusing to publish: the registry is the public npm registry or unset. Publish with --registry <the private npm-hosted registry> or NPM_CONFIG_REGISTRY set to it.',
  );
  process.exit(1);
}
console.log('publish-guard: RICE_UI_PUBLISH=1, publish allowed');
