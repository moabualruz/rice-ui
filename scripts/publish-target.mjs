// publish-target.mjs: the one rule for where an @moabualruz package may be published (used by publish-package.mjs and publish-guard.mjs).
// Only the private npm-hosted repository qualifies: not npmjs, not the read-only group, not a URL with credentials, a query or a fragment, and,
// when the operator names RICE_UI_PUBLISH_REGISTRY, exactly that registry.
export const HOSTED_PATH = '/repository/npm-hosted/';
const PUBLIC_HOST = /(?:^|\.)(?:npmjs\.(?:org|com)|yarnpkg\.com)\.?$/i;

export function normalRegistry(value) {
  if (!URL.canParse(value)) return '';
  const url = new URL(value);
  return `${url.origin}${url.pathname.replace(/\/?$/, '/')}`;
}

// Returns the reason a target is refused, or an empty string when it may receive the package.
export function publishTargetError(target, operator = '') {
  if (!target || !URL.canParse(target)) return 'the registry is unset or not a URL (npm would default to npmjs)';
  const url = new URL(target);
  if (!/^https?:$/.test(url.protocol)) return 'the registry is not an http or https URL';
  if (url.search || url.hash || url.username || url.password) return 'the registry URL carries a query, a fragment or credentials';
  if (PUBLIC_HOST.test(url.hostname)) return 'the registry is the public npm registry';
  if (url.pathname.replace(/\/?$/, '/') !== HOSTED_PATH) return 'the registry is not the private npm-hosted repository (the group is never a publish target)';
  if (operator && normalRegistry(operator) !== normalRegistry(target)) return 'the registry is not the one RICE_UI_PUBLISH_REGISTRY names';
  return '';
}
