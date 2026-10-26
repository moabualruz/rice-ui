#!/usr/bin/env bash
set -euo pipefail

: "${NVM_DIR:?the preprovisioned NVM directory must be mounted read-only}"
: "${GITHUB_PATH:?GitHub PATH output is required}"
test -s "$NVM_DIR/nvm.sh"
# shellcheck source=/dev/null
source "$NVM_DIR/nvm.sh" --no-use
nvm use 24.18.0
export PATH="$NVM_BIN:$PATH"
hash -r

test "$NVM_BIN" = "$NVM_DIR/versions/node/v24.18.0/bin"
test "$(command -v node)" = "$NVM_BIN/node"
test "$(command -v npm)" = "$NVM_BIN/npm"
node --input-type=module -e 'import { realpathSync } from "node:fs"; import assert from "node:assert/strict"; assert.equal(realpathSync(process.execPath), realpathSync(process.env.NVM_BIN + "/node")); assert.equal(process.version, "v24.18.0"); console.log("NVM node: " + process.execPath + " " + process.version);'
test "$(npm --version)" = "$(node -p 'require("./package.json").packageManager.replace(/^npm@/, "")')"
printf 'NVM npm: %s %s\n' "$(command -v npm)" "$(npm --version)"
printf '%s\n' "$NVM_BIN" >> "$GITHUB_PATH"
