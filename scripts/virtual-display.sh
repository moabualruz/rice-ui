#!/usr/bin/env bash
# virtual-display.sh: sourced helper that starts a virtual X display and tears it down.
# Route: Xvfb when installed, otherwise weston --backend=headless plus a rootful Xwayland.
# Nothing is installed. Linux with Bash, setsid and procps only. vd_spawn sets VD_OWNER/VD_PID;
# vd_running queries that owner, vd_stop closes it, and vd_reap closes all owners. The caller owns the trap.

PIDS=("${PIDS[@]:-}")
VD_W="${VD_W:-1280}"
VD_H="${VD_H:-800}"
VD_SCRIPT="${BASH_SOURCE[0]}"
VD_OWNERS=()
VD_ANCHORS=()
VD_CHILDREN=()
VD_CONTROL=()
VD_EVENTS=()
VD_CLOSED=()

vd_log() { printf '[display] %s\n' "$*"; }

vd_group_members() {
  local inventory
  local observer=$BASHPID
  inventory=$(ps -eo pid=,ppid=,pgid=,stat=) || return 1
  awk -v owner="$1" -v observer="$observer" '$3 == owner && $1 != owner && $1 != observer && $2 != observer && $4 !~ /^Z/ { print $1 }' <<< "$inventory"
}

vd_anchor() {
  local directory=$1 child request members rc=0 failed=0 stat child_status=pending
  shift
  umask 077
  trap ':' TERM
  stat=$(cat "/proc/$$/stat") || return 1
  stat=${stat##*) }
  local fields=()
  read -r -a fields <<< "$stat"
  [ "${fields[2]}" = "$$" ] || return 1
  exec 3>"$directory/events"
  "$@" </dev/null 3>&- &
  child=$!
  printf 'ready %s %s %s\n' "$$" "${fields[19]}" "$child" >&3
  while IFS= read -r request; do
    case "$request" in
      running)
        if jobs -pr | grep -qx "$child"; then printf 'running\n' >&3; else printf 'stopped\n' >&3; fi
        ;;
      stop) break ;;
      *) failed=1; break ;;
    esac
  done
  # This shell is still the live group leader for both signals. No caller signals a saved PID.
  kill -TERM -- "-$$" || failed=1
  if members=$(vd_group_members "$$"); then
    # Poll the group for a bounded grace (VD_TERM_GRACE_SECONDS, default 10) before escalating to KILL. A single
    # 1 s wait let Xwayland on a loaded host (load average about 50) miss it after a clean TERM, which reported a
    # leftover owner although every member exited.
    local polls=$(( ${VD_TERM_GRACE_SECONDS:-10} * 5 ))
    while [ -n "$members" ] && [ "$polls" -gt 0 ]; do
      IFS= read -r -t 0.2 request || true
      polls=$((polls - 1))
      members=$(vd_group_members "$$") || { failed=1; break; }
    done
  else
    failed=1
    members=unknown
  fi
  if ! jobs -pr | grep -qx "$child"; then
    wait "$child" || rc=$?
    child_status=$rc
  fi
  if [ "$failed" -ne 0 ] || [ -n "$members" ]; then
    printf 'kill-issued\ninventory-refused=%s\nchild-exit=%s\n' "$failed" "$child_status" >"$directory/result"
    kill -KILL -- "-$$"
    return 1
  fi
  wait "$child" || rc=$?
  printf 'term-complete\nchild-exit=%s\n' "$rc" >"$directory/result"
}

if [ "${BASH_SOURCE[0]}" = "$0" ] && [ "${1:-}" = --vd-anchor ]; then
  shift
  vd_anchor "$@"
  exit $?
fi

vd_spawn() {
  local name=$1 directory control events anchor message birth child known=0
  shift
  if [ "$(uname -s)" != Linux ] || [ "${BASH_VERSINFO[0]}" -lt 4 ] || [ ! -r /proc/self/stat ] || ! command -v setsid >/dev/null || ! command -v ps >/dev/null; then
    vd_log 'owned display launch prerequisites refused'; return 1
  fi
  case "$name" in ''|*[!a-zA-Z0-9-]*) vd_log 'owner name refused'; return 1 ;; esac
  VD_OWNER=${#VD_OWNERS[@]}
  directory="$WORK/vd-owner-$VD_OWNER"
  mkdir -m 700 "$directory" || return 1
  mkfifo -m 600 "$directory/control" "$directory/events" || return 1
  exec {control}<>"$directory/control"
  exec {events}<>"$directory/events"
  (
    exec {control}>&- {events}>&-
    exec setsid bash "$VD_SCRIPT" --vd-anchor "$directory" "$@" <"$directory/control"
  ) &
  anchor=$!
  VD_OWNERS+=("$name")
  VD_ANCHORS+=("$anchor")
  VD_CHILDREN+=("")
  VD_CONTROL+=("$control")
  VD_EVENTS+=("$events")
  VD_CLOSED+=(0)
  if IFS=' ' read -r -t 5 -u "$events" message known birth child && [ "$message" = ready ] && [ "$known" = "$anchor" ] && [[ "$birth" =~ ^[0-9]+$ ]] && [[ "$child" =~ ^[0-9]+$ ]]; then
    export VD_PID=$child
    VD_CHILDREN[VD_OWNER]=$child
    printf 'anchor=%s\nbirth=%s\nchild=%s\n' "$anchor" "$birth" "$child" >"$directory/owner"
    vd_log "owner=$VD_OWNER name=$name anchor=$anchor birth=$birth child=$child"
    return 0
  fi
  vd_log 'owned display readiness refused'
  vd_stop "$VD_OWNER" || true
  return 1
}

vd_running() {
  local owner=$1 message
  [[ "$owner" =~ ^[0-9]+$ ]] && [ "${VD_CLOSED[owner]:-1}" = 0 ] || return 1
  printf 'running\n' >&"${VD_CONTROL[owner]}" || return 1
  IFS= read -r -t 2 -u "${VD_EVENTS[owner]}" message && [ "$message" = running ]
}

vd_stop() {
  local owner=$1 anchor directory members rc=0 waited=0 control events
  [[ "$owner" =~ ^[0-9]+$ ]] && [ -n "${VD_ANCHORS[owner]:-}" ] || return 1
  [ "${VD_CLOSED[owner]}" = 0 ] || { [ "${VD_CLOSED[owner]}" = 1 ]; return; }
  anchor=${VD_ANCHORS[owner]}
  directory="$WORK/vd-owner-$owner"
  printf 'stop\n' >&"${VD_CONTROL[owner]}" || rc=1
  wait "$anchor" || waited=$?
  control=${VD_CONTROL[owner]}
  events=${VD_EVENTS[owner]}
  exec {control}>&-
  exec {events}>&-
  if members=$(vd_group_members "$anchor"); then
    [ -z "$members" ] || rc=1
  else
    rc=1
  fi
  if [ ! -f "$directory/result" ] || grep -q '^inventory-refused=1$' "$directory/result"; then rc=1; fi
  if ! { [ "$waited" = 0 ] && grep -qx term-complete "$directory/result"; } && ! { [ "$waited" = 137 ] && grep -qx kill-issued "$directory/result"; }; then rc=1; fi
  VD_CLOSED[owner]=$((rc + 1))
  vd_log "owner=$owner name=${VD_OWNERS[owner]} cleanup=$rc"
  return "$rc"
}

vd_start() {
  local n dnum=""
  for n in $(seq 90 130); do
    if [ ! -e "/tmp/.X11-unix/X$n" ] && [ ! -e "/tmp/.X$n-lock" ]; then dnum="$n"; break; fi
  done
  [ -n "$dnum" ] || { vd_log "no free X display number"; return 1; }
  export DISPLAY=":$dnum"
  if command -v Xvfb >/dev/null; then
    vd_log "route: Xvfb $(Xvfb -version 2>&1 | head -1)"
    vd_spawn xvfb Xvfb "$DISPLAY" -screen 0 "${VD_W}x${VD_H}x24" -nolisten tcp >"$WORK/xvfb.log" 2>&1 || return 1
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
    vd_spawn weston weston --backend=headless --socket="$sock" --width="$VD_W" --height="$VD_H" --no-config >"$WORK/weston.log" 2>&1 || return 1
    for _ in $(seq 1 50); do [ -S "$XDG_RUNTIME_DIR/$sock" ] && break; sleep 0.2; done
    [ -S "$XDG_RUNTIME_DIR/$sock" ] || { vd_log "weston socket did not appear"; tail -20 "$WORK/weston.log" >&2; return 1; }
    vd_spawn xwayland env WAYLAND_DISPLAY="$sock" Xwayland "$DISPLAY" -geometry "${VD_W}x${VD_H}" -noreset >"$WORK/xwayland.log" 2>&1 || return 1
  fi
  for _ in $(seq 1 50); do [ -S "/tmp/.X11-unix/X$dnum" ] && break; sleep 0.2; done
  [ -S "/tmp/.X11-unix/X$dnum" ] || { vd_log "X display $DISPLAY did not appear"; return 1; }
  vd_log "display $DISPLAY is up"
  # The app talks X11 to the virtual display and never sees the host's Wayland or X session.
  unset WAYLAND_DISPLAY
  export GDK_BACKEND=x11 WEBKIT_DISABLE_COMPOSITING_MODE=1 WEBKIT_DISABLE_DMABUF_RENDERER=1 LIBGL_ALWAYS_SOFTWARE=1 NO_AT_BRIDGE=1
}

vd_reap() {
  local p owner left=0
  for p in "${PIDS[@]:-}"; do
    if [ -n "$p" ]; then vd_log 'unregistered numeric PID refused'; left=1; fi
  done
  for ((owner=${#VD_OWNERS[@]}-1; owner>=0; owner--)); do vd_stop "$owner" || left=1; done
  vd_log "teardown: owners=${#VD_OWNERS[@]} leftover=$left"
  return "$left"
}
