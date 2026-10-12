#!/usr/bin/env bash
# Run the XCUITest accessibility audit (audit only, not a screen reader) on a simulator.
#   IOS_UDID   required, a booted simulator; the playground Release build must be installed
#   APP_ID     default com.moabualruz.riceuiplayground
#   CONTENT_SIZE  optional simctl content size (for example accessibility-extra-extra-extra-large)
#   OUT_DIR    default docs/prototype-evidence/a11y
# Exit status is xcodebuild's: non-zero when the audit reports issues.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
: "${IOS_UDID:?set IOS_UDID to a booted simulator}"
OUT_DIR="${OUT_DIR:-$here/../../../docs/prototype-evidence/a11y}"
mkdir -p "$OUT_DIR"
work="$(mktemp -d "${TMPDIR:-/tmp}/rice-ui-audit.XXXXXX")"
trap 'rm -rf "$work"' EXIT
# VoiceOver changes how XCTest touches are handled; the audit runs with it off
xcrun simctl spawn "$IOS_UDID" defaults write com.apple.Accessibility VoiceOverTouchEnabled -bool false
label="${CONTENT_SIZE:-default}"
[ -n "${CONTENT_SIZE:-}" ] && xcrun simctl ui "$IOS_UDID" content_size "$CONTENT_SIZE"
set +e
TEST_RUNNER_AUDIT_LABEL="$label" TEST_RUNNER_APP_ID="${APP_ID:-com.moabualruz.riceuiplayground}" \
  xcodebuild test -project "$here/ios-audit/RiceUIAudit.xcodeproj" -scheme AuditTests \
  -destination "platform=iOS Simulator,id=$IOS_UDID" -derivedDataPath "${DERIVED_DATA:-${XDG_CACHE_HOME:-$HOME/.cache}/rice-ui-audit-dd}" >"$work/xcodebuild.log" 2>&1
status=$?
set -e
[ -n "${CONTENT_SIZE:-}" ] && xcrun simctl ui "$IOS_UDID" content_size large
{
  echo "xcodebuild-exit	$status"
  echo "xcode	$(xcodebuild -version | paste -sd' ' -)"
  { grep -E 'AUDIT-SUMMARY' "$work/xcodebuild.log" || true; } | sort -u
  { grep -E 'error: .*AUDIT setting=' "$work/xcodebuild.log" || true; } | sed -E 's/^.*failed - //' | sort | uniq -c
  { grep -E 'Executed [0-9]+ tests' "$work/xcodebuild.log" || grep -E 'error:' "$work/xcodebuild.log" | head -5; } | tail -1
} >"$OUT_DIR/ios-audit-$label.txt"
cat "$OUT_DIR/ios-audit-$label.txt"
exit "$status"
