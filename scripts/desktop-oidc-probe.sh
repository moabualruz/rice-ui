#!/usr/bin/env bash
# macOS Bash 3.2+, Node 24 and an owned Tauri binary embedding oidc-probe.html.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN="${BIN:-$ROOT/apps/desktop/src-tauri/target/debug/rice-ui-desktop}"
PORT="${PORT:-18790}"
TIMEOUT="${TIMEOUT:-140}"
: "${WORK:?set WORK to a new owned proof-output directory}"
[ "$(uname -s)" = Darwin ]
[ -x "$BIN" ]
[ -f "$ROOT/packages/web/storybook-static/oidc-probe.html" ]
mkdir "$WORK"
PIDS=()
cleanup() {
  local rc=$?
  trap - EXIT INT TERM
  for pid in "${PIDS[@]:-}"; do
    [ -z "$pid" ] || kill -TERM "$pid" 2>/dev/null || true
  done
  for pid in "${PIDS[@]:-}"; do
    [ -z "$pid" ] || wait "$pid" 2>/dev/null || true
  done
  exit "$rc"
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
PORT="$PORT" node "$ROOT/packages/core/test/serve-desktop-oidc-stub.ts" >"$WORK/report.log" 2>&1 &
PIDS+=("$!")
ps -o pid=,lstart= -p "${PIDS[0]}"
ready=0
for _ in $(seq 1 30); do
  kill -0 "${PIDS[0]}" 2>/dev/null || break
  if curl --max-time 1 --silent --fail "http://127.0.0.1:$PORT/health" >/dev/null; then ready=1; break; fi
  sleep 0.2
done
[ "$ready" = 1 ]
RICE_UI_START_PATH="oidc-probe.html?stub=http://127.0.0.1:$PORT" "$BIN" >"$WORK/app.log" 2>&1 &
PIDS+=("$!")
ps -o pid=,lstart= -p "${PIDS[1]}"
reported=0
for _ in $(seq 1 "$TIMEOUT"); do
  if grep -q 'desktop oidc report:' "$WORK/report.log"; then reported=1; break; fi
  kill -0 "${PIDS[1]}" 2>/dev/null || break
  sleep 1
done
[ "$reported" = 1 ]
grep 'desktop oidc report:' "$WORK/report.log"
grep -q '"ok":true' "$WORK/report.log"
printf 'PASS: Tauri webview, system default browser, ephemeral loopback and core PKCE exchange\n'
