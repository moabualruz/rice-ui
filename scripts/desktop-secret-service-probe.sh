#!/usr/bin/env bash
# Linux Bash 4+, using a private bus, home and unlocked public-fixture collection.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
: "${WORK:?set WORK to a new owned proof-output directory}"
: "${TEST_BIN:?set TEST_BIN to the compiled desktop library test binary}"
BIN="${BIN:-$ROOT/apps/desktop/src-tauri/target/debug/rice-ui-desktop}"
if [[ ${1:-} == --private ]]; then
  mode=$2
  if [[ $mode == absent ]]; then
    timeout 15 "$TEST_BIN" session_store::linux::tests::absent_service_fails_closed --ignored --exact
    exit
  fi
  openssl rand -base64 32 | gnome-keyring-daemon --foreground --unlock --components=secrets --control-directory="$XDG_RUNTIME_DIR/keyring" >"$WORK/keyring-$mode.log" 2>&1 &
  keyring_pid=$!
  trap 'kill -TERM "$keyring_pid" 2>/dev/null || true; wait "$keyring_pid" 2>/dev/null || true' EXIT
  ps -p "$keyring_pid" -o pid=,lstart=,comm=
  ready=0
  for _ in $(seq 1 25); do
    if busctl --user --acquired list --no-pager | grep -q '^org.freedesktop.secrets '; then ready=1; break; fi
    kill -0 "$keyring_pid"
    sleep 0.2
  done
  [[ $ready == 1 ]]
  [[ $(busctl --user get-property org.freedesktop.secrets /org/freedesktop/secrets/collection/login org.freedesktop.Secret.Collection Locked) == 'b false' ]]
  if [[ $mode == native ]]; then
    timeout 30 "$TEST_BIN" session_store::linux::tests::private_service_roundtrip_and_locked_failure --ignored --exact
  else
    WORK="$WORK/webview" BIN="$BIN" PORT="${PORT:-18788}" bash "$ROOT/scripts/desktop-auth-probe.sh"
  fi
  exit
fi
[[ $(uname -s) == Linux ]]
[[ -x $TEST_BIN && -x $BIN ]]
for tool in dbus-run-session busctl gnome-keyring-daemon openssl timeout; do command -v "$tool" >/dev/null; done
mkdir -p "$WORK"
RUNTIME_ROOT="${RUNTIME_ROOT:-${XDG_RUNTIME_DIR:?set XDG_RUNTIME_DIR or RUNTIME_ROOT to an existing owned runtime directory}}"
[[ -d $RUNTIME_ROOT ]]
RUNTIMES=()
trap 'for runtime in "${RUNTIMES[@]}"; do rm -rf -- "$runtime"; done' EXIT
for mode in absent native webview; do
  home="$WORK/home-$mode"
  [[ ! -e $home ]]
  mkdir "$home"
  runtime=$(mktemp -d "$RUNTIME_ROOT/rice-ui-auth.XXXXXX")
  RUNTIMES+=("$runtime")
  chmod 700 "$home" "$runtime"
  config="$WORK/bus-$mode.conf"
  cat >"$config" <<EOF
<!DOCTYPE busconfig PUBLIC "-//freedesktop//DTD D-Bus Bus Configuration 1.0//EN" "http://www.freedesktop.org/standards/dbus/1.0/busconfig.dtd">
<busconfig><type>session</type><listen>unix:abstract=rice-ui-proof-$$-$mode</listen><auth>EXTERNAL</auth><policy context="default"><allow send_destination="*" eavesdrop="true"/><allow eavesdrop="true"/><allow own="*"/></policy></busconfig>
EOF
  env -u GNOME_KEYRING_CONTROL -u GNOME_KEYRING_PID -u DBUS_SESSION_BUS_ADDRESS HOME="$home" XDG_RUNTIME_DIR="$runtime" XDG_DATA_HOME="$home/.local/share" XDG_CONFIG_HOME="$home/.config" XDG_CACHE_HOME="$home/.cache" WORK="$WORK" TEST_BIN="$TEST_BIN" BIN="$BIN" dbus-run-session --config-file="$config" -- bash "$0" --private "$mode" >"$WORK/$mode.log" 2>&1
  cat "$WORK/$mode.log"
done
printf 'PASS: private Secret Service roundtrip, locked and absent fail closed, scoped webview IPC\n'
