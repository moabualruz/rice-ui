#!/usr/bin/env bash
# virtual-display.sh: sourced helper that starts a virtual X display and tears it down.
# Route: Xvfb when installed, otherwise weston --backend=headless plus a rootful Xwayland.
# Nothing is installed. Provides: vd_start (sets DISPLAY, appends to PIDS, needs WORK), vd_reap (kills PIDS, returns
# nonzero when one survives). The caller owns the trap. Linux only.

PIDS=("${PIDS[@]:-}")
VD_W="${VD_W:-1280}"
VD_H="${VD_H:-800}"

vd_log() { printf '[display] %s\n' "$*"; }

vd_start() {
  local n dnum=""
  for n in $(seq 90 130); do
    if [ ! -e "/tmp/.X11-unix/X$n" ] && [ ! -e "/tmp/.X$n-lock" ]; then dnum="$n"; break; fi
  done
  [ -n "$dnum" ] || { vd_log "no free X display number"; return 1; }
  export DISPLAY=":$dnum"
  if command -v Xvfb >/dev/null; then
    vd_log "route: Xvfb $(Xvfb -version 2>&1 | head -1)"
    Xvfb "$DISPLAY" -screen 0 "${VD_W}x${VD_H}x24" -nolisten tcp >"$WORK/xvfb.log" 2>&1 &
    PIDS+=("$!")
  else
    if ! command -v weston >/dev/null || ! command -v Xwayland >/dev/null; then
      vd_log "neither Xvfb nor weston plus Xwayland is installed"
      return 1
    fi
    vd_log "route: weston $(weston --version 2>&1 | head -1) headless plus rootful $(Xwayland -version 2>&1 | head -1)"
    export XDG_RUNTIME_DIR="$WORK/xdg"
    mkdir -p "$XDG_RUNTIME_DIR"
    chmod 700 "$XDG_RUNTIME_DIR"
    local sock="wl-rice-$dnum"
    weston --backend=headless --socket="$sock" --width="$VD_W" --height="$VD_H" --no-config >"$WORK/weston.log" 2>&1 &
    PIDS+=("$!")
    for _ in $(seq 1 50); do [ -S "$XDG_RUNTIME_DIR/$sock" ] && break; sleep 0.2; done
    [ -S "$XDG_RUNTIME_DIR/$sock" ] || { vd_log "weston socket did not appear"; tail -20 "$WORK/weston.log" >&2; return 1; }
    WAYLAND_DISPLAY="$sock" Xwayland "$DISPLAY" -geometry "${VD_W}x${VD_H}" -noreset >"$WORK/xwayland.log" 2>&1 &
    PIDS+=("$!")
  fi
  for _ in $(seq 1 50); do [ -S "/tmp/.X11-unix/X$dnum" ] && break; sleep 0.2; done
  [ -S "/tmp/.X11-unix/X$dnum" ] || { vd_log "X display $DISPLAY did not appear"; return 1; }
  vd_log "display $DISPLAY is up"
  # The app talks X11 to the virtual display and never sees the host's Wayland or X session.
  unset WAYLAND_DISPLAY
  export GDK_BACKEND=x11 WEBKIT_DISABLE_COMPOSITING_MODE=1 WEBKIT_DISABLE_DMABUF_RENDERER=1 LIBGL_ALWAYS_SOFTWARE=1 NO_AT_BRIDGE=1
}

# vd_alive: a process counts as alive unless it is gone or a zombie (killed but not yet reaped by this shell, which
# `kill -0` still reports as alive and once failed a green run).
vd_alive() {
  local state
  state="$(ps -o stat= -p "$1" 2>/dev/null | tr -d " ")"
  [ -n "$state" ] && [ "${state#Z}" = "$state" ]
}

vd_reap() {
  local p left=0
  for p in "${PIDS[@]:-}"; do [ -n "$p" ] && kill -TERM "$p" 2>/dev/null; done
  sleep 1
  for p in "${PIDS[@]:-}"; do [ -n "$p" ] && kill -KILL "$p" 2>/dev/null; done
  sleep 1
  for p in "${PIDS[@]:-}"; do
    if [ -n "$p" ] && vd_alive "$p"; then vd_log "FAIL: pid $p still alive after teardown"; left=1; fi
  done
  vd_log "teardown: pids checked=$(printf '%s\n' "${PIDS[@]:-}" | grep -c .) leftover=$left"
  return "$left"
}
