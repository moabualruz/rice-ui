#!/usr/bin/env bash
# macOS Bash 3.2+ or Linux Bash 4+, using only an owned binary and a public disposable credential.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN="${BIN:-$ROOT/apps/desktop/src-tauri/target/release/rice-ui-desktop}"
PORT="${PORT:-8788}"
TIMEOUT="${TIMEOUT:-45}"
MACOS="${MACOS:-0}"
: "${WORK:?set WORK to an owned proof-output directory}"
mkdir -p "$WORK"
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
  if [ "$MACOS" != 1 ] && declare -F vd_reap >/dev/null; then vd_reap || rc=1; fi
  exit "$rc"
}
trap cleanup EXIT INT TERM
[ -x "$BIN" ]
[ -f "$ROOT/packages/web/storybook-static/auth-probe.html" ]
PORT="$PORT" node "$ROOT/packages/core/test/serve-auth-report.ts" >"$WORK/report.log" 2>&1 &
PIDS+=("$!")
ps -o pid=,lstart= -p "${PIDS[0]}"
ready=0
for _ in $(seq 1 30); do
  if curl --silent --fail "http://127.0.0.1:$PORT/health" >/dev/null; then ready=1; break; fi
  sleep 0.2
done
[ "$ready" = 1 ]
if [ "$MACOS" != 1 ]; then
  . "$ROOT/scripts/virtual-display.sh"
  vd_start
fi
RICE_UI_START_PATH="auth-probe.html?stub=http://127.0.0.1:$PORT" "$BIN" >"$WORK/app.log" 2>&1 &
PIDS+=("$!")
ps -o pid=,lstart= -p "${PIDS[1]}"
reported=0
for _ in $(seq 1 "$TIMEOUT"); do
  if grep -q 'auth report:' "$WORK/report.log"; then reported=1; break; fi
  kill -0 "${PIDS[1]}" 2>/dev/null || break
  sleep 1
done
[ "$reported" = 1 ]
grep 'auth report:' "$WORK/report.log"
grep -q '"ok":true' "$WORK/report.log"
printf 'PASS: scoped Tauri OS keyring webview roundtrip\n'
