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
if [ "$MACOS" != 1 ]; then
  # shellcheck source=scripts/virtual-display.sh
  . "$ROOT/scripts/virtual-display.sh"
fi
cleanup() {
  local rc=$?
  trap - EXIT INT TERM
  if [ "$MACOS" = 1 ]; then
    for pid in "${PIDS[@]:-}"; do
      [ -z "$pid" ] || kill -TERM "$pid" 2>/dev/null || true
    done
    for pid in "${PIDS[@]:-}"; do
      [ -z "$pid" ] || wait "$pid" 2>/dev/null || true
    done
  else
    vd_reap || rc=1
  fi
  exit "$rc"
}
trap cleanup EXIT INT TERM
[ -x "$BIN" ]
[ -f "$ROOT/packages/web/storybook-static/auth-probe.html" ]
if [ "$MACOS" = 1 ]; then
  PORT="$PORT" node "$ROOT/packages/core/test/serve-auth-report.ts" >"$WORK/report.log" 2>&1 &
  STUB_PID=$!
  PIDS+=("$STUB_PID")
else
  vd_spawn report env PORT="$PORT" node "$ROOT/packages/core/test/serve-auth-report.ts" >"$WORK/report.log" 2>&1
  STUB_OWNER=$VD_OWNER
  STUB_PID=$VD_PID
fi
ps -o pid=,lstart= -p "$STUB_PID"
ready=0
for _ in $(seq 1 30); do
  if curl --silent --fail "http://127.0.0.1:$PORT/health" >/dev/null; then ready=1; break; fi
  if [ "$MACOS" = 1 ]; then kill -0 "$STUB_PID" 2>/dev/null || break; else vd_running "$STUB_OWNER" || break; fi
  sleep 0.2
done
[ "$ready" = 1 ]
if [ "$MACOS" = 1 ]; then
  RICE_UI_START_PATH="auth-probe.html?stub=http://127.0.0.1:$PORT" "$BIN" >"$WORK/app.log" 2>&1 &
  APP_PID=$!
  PIDS+=("$APP_PID")
else
  vd_start
  vd_spawn app env RICE_UI_START_PATH="auth-probe.html?stub=http://127.0.0.1:$PORT" "$BIN" >"$WORK/app.log" 2>&1
  APP_OWNER=$VD_OWNER
  APP_PID=$VD_PID
fi
ps -o pid=,lstart= -p "$APP_PID"
reported=0
for _ in $(seq 1 "$TIMEOUT"); do
  if grep -q 'auth report:' "$WORK/report.log"; then reported=1; break; fi
  if [ "$MACOS" = 1 ]; then kill -0 "$APP_PID" 2>/dev/null || break; else vd_running "$APP_OWNER" || break; fi
  sleep 1
done
[ "$reported" = 1 ]
grep 'auth report:' "$WORK/report.log"
grep -q '"ok":true' "$WORK/report.log"
printf 'PASS: scoped Tauri OS keyring webview roundtrip\n'
