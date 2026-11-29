#!/usr/bin/env bash
set -euo pipefail

: "${GITHUB_PATH:?GitHub PATH output is required}"
version=$(cat .node-version)
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
case "${1:-}" in
  --container)
    : "${RICE_UI_MISE_NODE_ROOT:?the preprovisioned mise Node directory must be mounted read-only}"
    installation="$RICE_UI_MISE_NODE_ROOT/$version"
    ;;
  ''|--install) installation=$(mise where "node@$version") ;;
  *) exit 2 ;;
esac
[[ "$installation" = /* ]]
bin="$installation/bin"
test -x "$bin/node"
test -x "$bin/npm"
export PATH="$bin:$PATH"
hash -r

unset npm_config_prefix NPM_CONFIG_PREFIX
test "$(command -v node)" = "$bin/node"
test "$(command -v npm)" = "$bin/npm"
node --input-type=module -e 'import { realpathSync } from "node:fs"; import assert from "node:assert/strict"; const [, path, version] = process.argv; assert.equal(realpathSync(process.execPath), realpathSync(path)); assert.equal(process.version, "v" + version);' "$bin/node" "$version"
npm_version=$(npm --version)
test "$npm_version" = "$(node -p 'require("./package.json").packageManager.replace(/^npm@/, "")')"
printf 'mise Node v%s and npm %s verified\n' "$version" "$npm_version"
printf '%s\n' "$bin" >> "$GITHUB_PATH"
if [ "${1:-}" = --install ]; then
  npm ci
fi
