#!/usr/bin/env bash
# desktop-linux-axe.sh: axe-core inside the real Tauri/WebKitGTK webview, under the virtual display, through a
# WebDriver endpoint. Route order (the first that works is used and printed; the other's error text is kept):
#   1. tauri-driver (from PATH, or $TAURI_DRIVER) in front of WebKitWebDriver;
#   2. WebKitWebDriver alone with webkitgtk:browserOptions.binary (what tauri-driver forwards to), with
#      TAURI_WEBVIEW_AUTOMATION=true in the environment so the app enables automation.
# Set ROUTE=tauri-driver or ROUTE=webkit to force one. Nothing is installed.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN="${BIN:-$ROOT/apps/desktop/src-tauri/target/release/rice-ui-desktop}"
PORT="${PORT:-4444}"
ROUTE="${ROUTE:-auto}"
WORK="${WORK:-$(mktemp -d "${RUNNER_TEMP:-/tmp}/rice-ui-axe.XXXXXX")}"
mkdir -p "$WORK"
chmod 700 "$WORK"
# shellcheck source=scripts/virtual-display.sh
. "$ROOT/scripts/virtual-display.sh"

log() { printf '[axe] %s\n' "$*"; }

teardown() {
  local rc=$?
  trap - EXIT INT TERM
  vd_reap || rc=1
  rm -rf "$WORK/xdg"
  log "exit status $rc"
  exit "$rc"
}
trap teardown EXIT INT TERM

[ -x "$BIN" ] || { log "FAIL: binary not found: $BIN"; exit 1; }
vd_start || { log "FAIL: virtual display did not start"; exit 1; }
export TAURI_WEBVIEW_AUTOMATION=true

TD="${TAURI_DRIVER:-$(command -v tauri-driver || true)}"
WKD="$(command -v WebKitWebDriver || true)"
[ -n "$WKD" ] || { log "FAIL: WebKitWebDriver (webkit2gtk-driver) is not installed"; exit 1; }
log "WebKitWebDriver: $WKD ($("$WKD" --help 2>&1 | head -1)); tauri-driver: ${TD:-absent}"

run_route() {
  local kind="$1" pid rc
  case "$kind" in
    tauri-driver) "$TD" --port "$PORT" --native-driver "$WKD" --native-port "$((PORT + 1))" >"$WORK/driver-$kind.log" 2>&1 & ;;
    webkit) "$WKD" --port="$PORT" >"$WORK/driver-$kind.log" 2>&1 & ;;
  esac
  pid=$!
  PIDS+=("$pid")
  for _ in $(seq 1 50); do (exec 3<>"/dev/tcp/127.0.0.1/$PORT") 2>/dev/null && break; sleep 0.2; done
  log "route $kind (driver pid $pid)"
  DRIVER_URL="http://127.0.0.1:$PORT" DRIVER_KIND="$kind" BIN="$BIN" node "$ROOT/apps/desktop/scripts/axe-webview.mjs"
  rc=$?
  kill -TERM "$pid" 2>/dev/null
  sleep 1
  pkill -TERM -f "^$BIN" 2>/dev/null
  [ "$rc" -eq 0 ] || { log "route $kind failed (rc=$rc); driver log tail:"; tail -15 "$WORK/driver-$kind.log" | sed 's/^/[axe]   /'; }
  return "$rc"
}

RC=1
if [ "$ROUTE" = auto ] || [ "$ROUTE" = tauri-driver ]; then
  if [ -n "$TD" ]; then run_route tauri-driver; RC=$?; else log "tauri-driver route skipped: not installed"; fi
fi
if [ "$RC" -ne 0 ] && { [ "$ROUTE" = auto ] || [ "$ROUTE" = webkit ]; }; then
  PORT=$((PORT + 10))
  run_route webkit
  RC=$?
fi
if [ "$RC" -eq 0 ]; then log "PASS"; else log "FAILED"; fi
exit "$RC"
