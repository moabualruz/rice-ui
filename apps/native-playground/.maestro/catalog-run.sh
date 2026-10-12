#!/usr/bin/env bash
# catalog-run.sh: run the generated Maestro catalog flow on one device and keep the evidence (ticket rice-ui-v1/11).
#   PLATFORM    ios | android (required)
#   IOS_UDID / ANDROID_SERIAL   the device (required for the platform chosen; emulators and simulators only, D4)
#   OUT_DIR     default docs/prototype-evidence/native-catalog
# The app must be installed from a build with EXPO_PUBLIC_RICE_SCREEN=catalog. Screenshots named key-* (3 themes x 4
# visual components, dark mode) are copied to OUT_DIR; every other screenshot is hashed into <platform>-catalog-hashes.tsv.
# The run log (<platform>-catalog-run.log) records the duration, the Maestro version and the device.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
: "${PLATFORM:?set PLATFORM=ios or android}"
OUT_DIR="${OUT_DIR:-$here/../../../docs/prototype-evidence/native-catalog}"
mkdir -p "$OUT_DIR"
case "$PLATFORM" in
  ios) : "${IOS_UDID:?set IOS_UDID}"; device="$IOS_UDID" ;;
  android)
    : "${ANDROID_SERIAL:?set ANDROID_SERIAL}"
    case "$ANDROID_SERIAL" in emulator-*) ;; *) echo "refusing a non-emulator serial: $ANDROID_SERIAL" >&2; exit 2 ;; esac
    device="$ANDROID_SERIAL"
    [ -n "${ANDROID_HOME:-}" ] && PATH="$ANDROID_HOME/platform-tools:$PATH"
    ;;
  *) echo "PLATFORM must be ios or android" >&2; exit 2 ;;
esac
work="$(mktemp -d "${TMPDIR:-/tmp}/rice-ui-catalog.XXXXXX")"
trap 'rm -rf "$work"' EXIT
log="$OUT_DIR/$PLATFORM-catalog-run.log"
{
  echo "date	$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "platform	$PLATFORM"
  echo "device	$device"
  echo "maestro	$(maestro --version 2>/dev/null | tail -1)"
} >"$log"
start=$(date +%s)
set +e
maestro --device "$device" test --debug-output="$work/out" --flatten-debug-output "$here/catalog.yaml" >"$work/maestro.log" 2>&1
status=$?
set -e
end=$(date +%s)
{
  echo "maestro-exit	$status"
  echo "duration-seconds	$((end - start))"
  echo "steps-completed	$(grep -c 'COMPLETED' "$work/maestro.log" || true)"
  echo "steps-failed	$(grep -c 'FAILED' "$work/maestro.log" || true)"
} >>"$log"
shots="$(find "$work/out" -path '*takeScreenshot*' -name '*.png' | sort)"
: >"$OUT_DIR/$PLATFORM-catalog-hashes.tsv"
for f in $shots; do
  name="$(basename "$f" .png)"
  case "$name" in
    key-*) cp "$f" "$OUT_DIR/$PLATFORM-$name.png" ;;
  esac
  printf '%s\t%s\n' "$name" "$(shasum -a 256 "$f" | cut -d' ' -f1)" >>"$OUT_DIR/$PLATFORM-catalog-hashes.tsv"
done
echo "screenshots	$(printf '%s\n' "$shots" | grep -c .)" >>"$log"
cat "$log"
grep -E 'FAILED' "$work/maestro.log" | head -3 || true
exit "$status"
