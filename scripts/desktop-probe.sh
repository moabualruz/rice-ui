#!/usr/bin/env bash
# desktop-probe.sh: CORS, cookie and SSE streaming probe from inside the real Tauri webview (rice-ui-v1 ticket 05).
# Starts the live stub (packages/core/test/serve-live-stub.ts) on loopback, launches the built shell with
# RICE_UI_START_PATH pointing at the bundled probe page (apps/desktop/probe/probe.ts, built by `npm run probe -w
# @moabualruz/rice-ui-desktop`), waits for the probe's report, which the stub logs, and asserts it passed. The
# webview's own origin is printed from the stub's request log (an Origin header cannot be forged by the page).
#   Linux: runs under the virtual display (scripts/virtual-display.sh). macOS: set MACOS=1 to launch on the desktop.
#   BIN  shell binary (default apps/desktop/src-tauri/target/release/rice-ui-desktop)   PORT  stub port (default 8787)
#   TIMEOUT  seconds to wait for the report (default 40)   LOG_OUT  optional path: copy the stub log there
#   PROBE_CLEANUP_GRACE_SECONDS  owned macOS child TERM grace (1-30 seconds, default 5); KILL grace is 2 seconds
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
PID_BIRTHS=()
PID_ROLES=()
if [ "$MACOS" != 1 ]; then
  # shellcheck source=scripts/virtual-display.sh
  . "$ROOT/scripts/virtual-display.sh"
fi
log() { printf '[probe] %s\n' "$*"; }

probe_owned_running() {
  jobs -pr | grep -qx "$1" || jobs -ps | grep -qx "$1"
}

probe_owned_record() {
  local pid=$1 role=$2 birth
  PIDS+=("$pid")
  PID_ROLES+=("$role")
  PID_BIRTHS+=("")
  birth=$(LC_ALL=C ps -p "$pid" -o lstart=) || return 1
  [ -n "$birth" ] || return 1
  PID_BIRTHS[${#PID_BIRTHS[@]}-1]=$birth
  log "owned role=$role pid=$pid birth=$birth"
}

probe_owned_signal() {
  local index=$1 signal=$2 pid birth
  pid=${PIDS[index]}
  probe_owned_running "$pid" || return 0
  birth=$(LC_ALL=C ps -p "$pid" -o lstart=) || { ! probe_owned_running "$pid"; return; }
  [ -n "${PID_BIRTHS[index]}" ] && [ "$birth" = "${PID_BIRTHS[index]}" ] || return 1
  probe_owned_running "$pid" || return 0
  kill -"$signal" "$pid" 2>/dev/null || { ! probe_owned_running "$pid"; return; }
}

probe_owned_await() {
  local pid=$1 deadline=$((SECONDS + $2)) request
  # The owning Bash job table tracks direct children, including stopped jobs. The FIFO read
  # is a bounded native wait, not another watcher process or a signal to the caller's group.
  while probe_owned_running "$pid" && [ "$SECONDS" -lt "$deadline" ]; do
    if [ "${WAIT_FIFO:-0}" = 1 ]; then IFS= read -r -t 1 -u 9 request || true; else sleep 0.2; fi
  done
  ! probe_owned_running "$pid"
}

probe_owned_reap() {
  local index pid status left=0 grace=${PROBE_CLEANUP_GRACE_SECONDS:-5}
  case "$grace" in [1-9]|[12][0-9]|30) ;; *) log 'cleanup failed: invalid TERM grace'; return 1 ;; esac
  # A reused WORK may still hold the previous FIFO; a FIFO that cannot be made must never leave the children unsignalled, so the wait polls instead.
  rm -f "$WORK/cleanup-wait"
  WAIT_FIFO=0
  if mkfifo -m 600 "$WORK/cleanup-wait" && exec 9<>"$WORK/cleanup-wait"; then WAIT_FIFO=1; else log 'cleanup: wait FIFO unavailable, polling'; fi
  for ((index=${#PIDS[@]}-1; index>=0; index--)); do
    pid=${PIDS[index]}
    if ! probe_owned_signal "$index" TERM; then
      log "cleanup failed: ownership unavailable role=${PID_ROLES[index]} pid=$pid"
      left=1
      continue
    fi
    if ! probe_owned_await "$pid" "$grace"; then
      if ! probe_owned_signal "$index" KILL || ! probe_owned_await "$pid" 2; then
        log "cleanup failed: exit unproven role=${PID_ROLES[index]} pid=$pid"
        left=1
        continue
      fi
    fi
    status=0
    wait "$pid" || status=$?
    log "owned role=${PID_ROLES[index]} pid=$pid exited=$status"
  done
  [ "$WAIT_FIFO" = 1 ] && exec 9>&-
  return "$left"
}

teardown() {
  local rc=$?
  trap - EXIT INT TERM
  if [ "$MACOS" = 1 ]; then
    probe_owned_reap || { [ "$rc" -ne 0 ] || rc=1; }
  else
    vd_reap || { [ "$rc" -ne 0 ] || rc=1; }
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
  probe_owned_record "$STUB_PID" stub || { log 'FAIL: owned stub identity unavailable'; exit 1; }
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
  probe_owned_record "$APP_PID" app || { log 'FAIL: owned app identity unavailable'; exit 1; }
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
