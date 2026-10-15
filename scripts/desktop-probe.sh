#!/usr/bin/env bash
# desktop-probe.sh: CORS, cookie and SSE streaming probe from inside the real Tauri webview (rice-ui-v1 ticket 05).
# Starts the live stub (packages/core/test/serve-live-stub.ts) on loopback, launches the built shell with
# RICE_UI_START_PATH pointing at the bundled probe page (apps/desktop/probe/probe.ts, built by `npm run probe -w
# @moabualruz/rice-ui-desktop`), waits for the probe's report, which the stub logs, and asserts it passed. The
# webview's own origin is printed from the stub's request log (an Origin header cannot be forged by the page).
#   Linux: runs under the virtual display (scripts/virtual-display.sh). macOS: set MACOS=1 to launch on the desktop.
#   BIN  shell binary (default apps/desktop/src-tauri/target/release/rice-ui-desktop)   PORT  stub port (default 8787)
#   TIMEOUT  seconds to wait for the report (default 40)   LOG_OUT  optional path: copy the stub log there
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN="${BIN:-$ROOT/apps/desktop/src-tauri/target/release/rice-ui-desktop}"
PORT="${PORT:-8787}"
TIMEOUT="${TIMEOUT:-40}"
MACOS="${MACOS:-0}"
WORK="${WORK:-$(mktemp -d "${RUNNER_TEMP:-${TMPDIR:-/tmp}}/rice-ui-probe.XXXXXX")}"
mkdir -p "$WORK"
chmod 700 "$WORK"
PIDS=()
if [ "$MACOS" != 1 ]; then
  # shellcheck source=scripts/virtual-display.sh
  . "$ROOT/scripts/virtual-display.sh"
fi
log() { printf '[probe] %s\n' "$*"; }

teardown() {
  local rc=$?
  trap - EXIT INT TERM
  if [ "$MACOS" = 1 ]; then
    for p in "${PIDS[@]:-}"; do [ -n "$p" ] && kill -TERM "$p" 2>/dev/null; done
  else
    vd_reap || rc=1
  fi
  [ -z "${LOG_OUT:-}" ] || cp "$WORK/stub.log" "$LOG_OUT" 2>/dev/null
  rm -rf "$WORK/xdg"
  log "exit status $rc"
  exit "$rc"
}
trap teardown EXIT INT TERM

[ -x "$BIN" ] || { log "FAIL: binary not found: $BIN"; exit 1; }
[ -f "$ROOT/packages/web/storybook-static/probe.html" ] || { log "FAIL: probe.html missing; run the catalog build and npm run probe"; exit 1; }

if [ "$MACOS" = 1 ]; then
  HOST=127.0.0.1 PORT="$PORT" TICK_MS=300 node "$ROOT/packages/core/test/serve-live-stub.ts" >"$WORK/stub.log" 2>&1 &
  STUB_PID=$!
  PIDS+=("$STUB_PID")
else
  vd_spawn stub env HOST=127.0.0.1 PORT="$PORT" TICK_MS=300 node "$ROOT/packages/core/test/serve-live-stub.ts" >"$WORK/stub.log" 2>&1 || { log "FAIL: owned stub launch failed"; exit 1; }
  STUB_OWNER=$VD_OWNER
  STUB_PID=$VD_PID
fi
ready=0
for _ in $(seq 1 50); do
  if (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null; then ready=1; break; fi
  if [ "$MACOS" = 1 ]; then kill -0 "$STUB_PID" 2>/dev/null || break; else vd_running "$STUB_OWNER" || break; fi
  sleep 0.2
done
[ "$ready" = 1 ] || { log "FAIL: stub did not become ready"; exit 1; }
log "stub up on 127.0.0.1:$PORT (pid $STUB_PID)"

if [ "$MACOS" = 1 ]; then
  RICE_UI_START_PATH="probe.html?stub=http://127.0.0.1:$PORT" "$BIN" >"$WORK/app.log" 2>&1 &
  APP_PID=$!
  PIDS+=("$APP_PID")
else
  vd_start || { log "FAIL: virtual display did not start"; exit 1; }
  vd_spawn app env RICE_UI_START_PATH="probe.html?stub=http://127.0.0.1:$PORT" "$BIN" >"$WORK/app.log" 2>&1 || { log "FAIL: owned shell launch failed"; exit 1; }
  APP_OWNER=$VD_OWNER
  APP_PID=$VD_PID
fi
log "shell pid $APP_PID"

ok=0
for _ in $(seq 1 "$TIMEOUT"); do
  grep -q 'probe report:' "$WORK/stub.log" && { ok=1; break; }
  if [ "$MACOS" = 1 ]; then kill -0 "$APP_PID" 2>/dev/null; else vd_running "$APP_OWNER"; fi || { log "FAIL: shell exited before the probe reported"; tail -20 "$WORK/app.log"; break; }
  sleep 1
done
log "stub request log:"
sed 's/^/[probe]   /' "$WORK/stub.log" | cut -c1-260 | head -40
if [ "$ok" -ne 1 ]; then log "FAIL: no probe report within ${TIMEOUT}s"; exit 1; fi
REPORT="$(grep 'probe report:' "$WORK/stub.log" | tail -1)"
echo "$REPORT" | grep -q '"probe":"rice-ui-sse","ok":true' || { log "FAIL: the probe reported a failure"; echo "[probe] $REPORT"; exit 1; }
ORIGIN="$(grep -o 'origin=[^ ]*' "$WORK/stub.log" | sort | uniq -c | sort -rn | head -1)"
log "PASS: the probe passed from the webview origin ($ORIGIN)"
