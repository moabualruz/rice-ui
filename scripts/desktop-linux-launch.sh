#!/usr/bin/env bash
# desktop-linux-launch.sh: launch the built Tauri catalog binary under a virtual display, assert the window
# title, hold the process for HOLD_SECONDS, capture a screenshot, assert it is not blank, print its SHA-256 and
# tear everything down (no display server or app process may remain).
#
# Display route (scripts/virtual-display.sh): Xvfb when installed, otherwise weston headless plus a rootful
# Xwayland, both already present on the runner pool host. Nothing is installed. Linux x86-64 and arm64
# (tickets rice-ui-v1/02 and 23); Wayland-native rendering is out of scope.
#
# Environment:
#   BIN            binary path (default apps/desktop/src-tauri/target/release/rice-ui-desktop)
#   HOLD_SECONDS   how long the process must stay up (default 30)
#   SHOT_OUT       optional path: copy the PNG there (local evidence runs; CI never uploads it)
#   WORK           scratch directory (default a fresh mktemp under RUNNER_TEMP or /tmp)
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BIN="${BIN:-$ROOT/apps/desktop/src-tauri/target/release/rice-ui-desktop}"
HOLD_SECONDS="${HOLD_SECONDS:-30}"
TITLE="Rice UI Catalog"
W=1280
H=800
export VD_W=$W VD_H=$H
WORK="${WORK:-$(mktemp -d "${RUNNER_TEMP:-/tmp}/rice-ui-launch.XXXXXX")}"
mkdir -p "$WORK"
chmod 700 "$WORK"
# shellcheck source=scripts/virtual-display.sh
. "$ROOT/scripts/virtual-display.sh"

FAIL=0
log() { printf '[launch] %s\n' "$*"; }
fail() { printf '[launch] FAIL: %s\n' "$*" >&2; FAIL=1; }

teardown() {
  local rc=$?
  trap - EXIT INT TERM
  vd_reap || rc=1
  [ "$FAIL" -eq 0 ] || rc=1
  log "exit status $rc"
  rm -rf "$WORK/xdg"
  exit "$rc"
}
trap teardown EXIT INT TERM

for t in xprop xdotool import; do
  command -v "$t" >/dev/null || { fail "$t is required on the runner"; exit 1; }
done
IM=""
IDENTIFY=()
if command -v magick >/dev/null; then
  IM="magick"
  IDENTIFY=(magick identify)
elif command -v convert >/dev/null && command -v identify >/dev/null; then
  IM="convert"
  IDENTIFY=(identify)
fi
[ -n "$IM" ] || { fail "ImageMagick magick or convert plus identify is required"; exit 1; }
[ -x "$BIN" ] || { fail "binary not found or not executable: $BIN"; exit 1; }
log "binary: $(file -b "$BIN" | cut -c1-80); $(stat -c %s "$BIN") bytes"

vd_start || { fail "virtual display did not start"; exit 1; }

vd_spawn app "$BIN" >"$WORK/app.log" 2>&1 || { fail "owned app launch failed"; exit 1; }
APP_OWNER=$VD_OWNER
APP_PID=$VD_PID
log "app pid $APP_PID"

WID=""
for _ in $(seq 1 100); do
  WID="$(xdotool search --name "^${TITLE}\$" 2>/dev/null | head -1)"
  [ -n "$WID" ] && break
  vd_running "$APP_OWNER" || break
  sleep 0.2
done
if [ -z "$WID" ]; then
  fail "no window titled '$TITLE' appeared"
  tail -30 "$WORK/app.log" >&2
  exit 1
fi
WM_NAME="$(xprop -id "$WID" WM_NAME 2>/dev/null || true)"
log "window id $WID: $WM_NAME"
case "$WM_NAME" in *"\"$TITLE\""*) log "title assertion passed" ;; *) fail "WM_NAME is not '$TITLE'" ;; esac

log "holding for ${HOLD_SECONDS}s"
for _ in $(seq 1 "$HOLD_SECONDS"); do
  if ! vd_running "$APP_OWNER"; then fail "app exited during the hold"; tail -30 "$WORK/app.log" >&2; exit 1; fi
  sleep 1
done
log "app still up after ${HOLD_SECONDS}s"

SHOT="$WORK/catalog.png"
import -display "$DISPLAY" -window root "$SHOT" || { fail "import failed"; exit 1; }
DIM="$("${IDENTIFY[@]}" -format '%wx%h' "$SHOT" 2>/dev/null)"
STD="$($IM "$SHOT" -colorspace Gray -format '%[fx:standard_deviation]' info: 2>/dev/null)"
COLORS="$($IM "$SHOT" -format '%k' info: 2>/dev/null)"
log "screenshot: dimensions=$DIM gray-stddev=$STD unique-colors=$COLORS"
[ "$DIM" = "${W}x${H}" ] || fail "unexpected screenshot dimensions $DIM (want ${W}x${H})"
awk -v s="$STD" 'BEGIN { exit !(s > 0.02) }' || fail "screenshot looks blank (stddev $STD <= 0.02)"
[ "${COLORS:-0}" -ge 16 ] || fail "screenshot has only ${COLORS:-0} colors"
log "screenshot sha256 $(sha256sum "$SHOT" | cut -d' ' -f1)"
if [ -n "${SHOT_OUT:-}" ]; then
  cp "$SHOT" "$SHOT_OUT"
  log "copied screenshot to $SHOT_OUT"
fi

if [ "$FAIL" -eq 0 ]; then log "PASS"; else log "assertions failed"; fi
