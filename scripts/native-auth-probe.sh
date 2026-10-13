#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PLATFORM="${1:?usage: native-auth-probe.sh <ios|android> <owned-device-id> [maestro arguments]}"
DEVICE="${2:?an explicitly selected proof-owned device is required}"
shift 2
case "$PLATFORM" in
  android)
    case "$DEVICE" in emulator-[0-9]*) ;; *) exit 2 ;; esac
    ADB="${ADB:-${ANDROID_HOME:?set ANDROID_HOME or ADB}/platform-tools/adb}"
    [ "$("$ADB" -s "$DEVICE" shell getprop sys.boot_completed | tr -d '\r')" = 1 ]
    "$ADB" -s "$DEVICE" shell am force-stop com.android.chrome
    ;;
  ios) ;;
  *) exit 2 ;;
esac
curl --silent --show-error --fail http://127.0.0.1:18789/health >/dev/null
exec "${MAESTRO:-maestro}" --device "$DEVICE" test "$ROOT/apps/native-playground/.maestro/auth.yaml" "$@"
