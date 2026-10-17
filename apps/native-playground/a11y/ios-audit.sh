#!/usr/bin/env bash
# Run the native XCUITest audit or explicit iOS27 VoiceOver spoken-name traversal.
#   IOS_UDID   required, a booted simulator; the playground Release build must be installed
#   APP_ID     default com.moabualruz.riceuiplayground
#   CONTENT_SIZE  optional simctl content size (for example accessibility-extra-extra-extra-large)
#   CATALOG_SCENE optional catalog | viewers | graph | federation, matching the installed build
#   CATALOG_COMPONENTS optional comma-separated subset for a focused audit; the receipt retains that scope
#   CATALOG_CASE_IDS optional comma-separated Component/name entries from that subset
#   CATALOG_VOICEOVER=1 selects actual spoken output instead of the audit
#   CATALOG_TEST_TIMEOUT_SECONDS overrides the total test budget (default 1800 per selected case)
#   OUT_DIR    default docs/prototype-evidence/a11y
# Exit status is xcodebuild's: non-zero when the audit reports issues.
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
: "${IOS_UDID:?set IOS_UDID to a booted simulator}"
OUT_DIR="${OUT_DIR:-$here/../../../docs/prototype-evidence/a11y}"
mkdir -p "$OUT_DIR"
audit_pid=""
audit_birth=""
stop_audit() {
  [ -n "$audit_pid" ] || return 0
  if [ "$(ps -p "$audit_pid" -o lstart= 2>/dev/null || true)" = "$audit_birth" ]; then
    kill "$audit_pid" 2>/dev/null || true
    for _ in $(seq 1 20); do
      kill -0 "$audit_pid" 2>/dev/null || break
      sleep 0.1
    done
    if [ "$(ps -p "$audit_pid" -o lstart= 2>/dev/null || true)" = "$audit_birth" ]; then
      kill -KILL "$audit_pid" 2>/dev/null || true
    fi
  fi
  wait "$audit_pid" 2>/dev/null || true
}
trap stop_audit EXIT
cases="[]"
if [ -n "${CATALOG_SCENE:-}" ]; then
  cases="$(node --input-type=module - "$here/../catalog" "$CATALOG_SCENE" "${CATALOG_COMPONENTS:-}" "${CATALOG_CASE_IDS:-}" <<'NODE'
import fs from 'node:fs';
const [root, scene, subset, caseSubset] = process.argv.slice(2);
const meta = JSON.parse(fs.readFileSync(`${root}/meta.json`));
const screens = JSON.parse(fs.readFileSync(`${root}/screens.json`));
if (scene !== 'catalog' && !(scene in screens)) throw new Error('invalid catalog scene');
const own = new Set(Object.values(screens).flat());
const allowed = scene === 'catalog' ? Object.keys(meta).filter(name => !own.has(name)) : screens[scene];
const selected = subset ? subset.split(',') : allowed;
if (!selected.length || new Set(selected).size !== selected.length || selected.some(name => !allowed.includes(name))) throw new Error('invalid component subset');
const cases = selected.flatMap(component => Object.entries(meta[component]).map(([name, entry]) => {
  const expected = component === 'ConfigForm' ? [entry.expect.at(-1), ...entry.expect.slice(0, -1)] : (entry.expect ?? []);
  return {component, name, expected: [...expected, ...(entry.labels ?? [])]};
}));
if (cases.some(item => !item.expected.length || item.expected.some(text => typeof text !== 'string' || !text))) throw new Error('invalid catalog expectations');
const requested = caseSubset ? caseSubset.split(',') : [];
if (new Set(requested).size !== requested.length || requested.some(id => !cases.some(item => `${item.component}/${item.name}` === id))) throw new Error('invalid case subset');
process.stdout.write(JSON.stringify(requested.length ? cases.filter(item => requested.includes(`${item.component}/${item.name}`)) : cases));
NODE
  )"
fi
mode="audit"
test_selection=(-skip-testing:AuditTests/AuditTests/testVoiceOverCatalogNames)
if [ "${CATALOG_VOICEOVER:-0}" = "1" ]; then
  [ -n "${CATALOG_SCENE:-}" ] || { echo "VoiceOver traversal requires a catalog scene" >&2; exit 2; }
  mode="voiceover"
  test_selection=(-only-testing:AuditTests/AuditTests/testVoiceOverCatalogNames)
fi
test_timeout="${CATALOG_TEST_TIMEOUT_SECONDS:-$(node --input-type=module -e 'console.log(Math.max(1, JSON.parse(process.argv[1]).length) * 1800)' "$cases")}"
[[ "$test_timeout" =~ ^[1-9][0-9]*$ ]] || { echo "invalid native test timeout" >&2; exit 2; }
label="${CONTENT_SIZE:-default}"
audit_log="$OUT_DIR/ios-$mode-$label-xcodebuild.log"
summary="$OUT_DIR/ios-$mode-$label.txt"
[ ! -e "$audit_log" ] || { echo "refusing to replace retained audit output" >&2; exit 2; }
printf '%s\n' "$cases" >"$OUT_DIR/ios-$mode-$label-cases.json"
# VoiceOver changes how XCTest touches are handled; the audit runs with it off
xcrun simctl spawn "$IOS_UDID" defaults write com.apple.Accessibility VoiceOverTouchEnabled -bool false
[ -n "${CONTENT_SIZE:-}" ] && xcrun simctl ui "$IOS_UDID" content_size "$CONTENT_SIZE"
set +e
TEST_RUNNER_AUDIT_LABEL="$label" TEST_RUNNER_APP_ID="${APP_ID:-com.moabualruz.riceuiplayground}" \
  TEST_RUNNER_CATALOG_SCENE="${CATALOG_SCENE:-}" TEST_RUNNER_CATALOG_CASES="$cases" TEST_RUNNER_CATALOG_VOICEOVER="${CATALOG_VOICEOVER:-0}" \
  xcodebuild test -project "$here/ios-audit/RiceUIAudit.xcodeproj" -scheme AuditTests "${test_selection[@]}" \
  -collect-test-diagnostics never \
  -resultBundlePath "$OUT_DIR/ios-$mode-$label.xcresult" \
  -test-timeouts-enabled YES -default-test-execution-time-allowance "$test_timeout" -maximum-test-execution-time-allowance "$test_timeout" \
  -destination "platform=iOS Simulator,id=$IOS_UDID" -derivedDataPath "${DERIVED_DATA:-${XDG_CACHE_HOME:-$HOME/.cache}/rice-ui-audit-dd}" >"$audit_log" 2>&1 &
audit_pid=$!
audit_birth="$(ps -p "$audit_pid" -o lstart= 2>/dev/null || true)"
printf 'owned-audit-pid\t%s\nbirth\t%s\ndevice\t%s\n' "$audit_pid" "$audit_birth" "$IOS_UDID"
wait "$audit_pid"
status=$?
stop_audit
set -e
if [ -z "$audit_birth" ] && [ "$status" -eq 0 ]; then
  echo "could not bind the owned audit process" >&2
  status=1
fi
[ -n "${CONTENT_SIZE:-}" ] && xcrun simctl ui "$IOS_UDID" content_size large
{
  echo "xcodebuild-exit	$status"
  echo "xcode	$(xcodebuild -version | paste -sd' ' -)"
  { grep -E 'AUDIT-SUMMARY|AUDIT-CATALOG|VOICEOVER-CATALOG|VOICEOVER-CASE|VOICEOVER-CLEANUP' "$audit_log" || true; } | sort -u
  { grep -E 'error: .*AUDIT setting=' "$audit_log" || true; } | sed -E 's/^.*failed - //' | sort | uniq -c
  { grep -E 'Executed [0-9]+ tests?' "$audit_log" || grep -E 'error:' "$audit_log" | head -5; } | tail -1
} >"$summary"
printf 'owned-audit-pid\t%s\nbirth\t%s\ndevice\t%s\ncatalog-scene\t%s\n' "$audit_pid" "$audit_birth" "$IOS_UDID" "${CATALOG_SCENE:-original-playground}" >>"$summary"
cat "$summary"
exit "$status"
