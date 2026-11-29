#!/usr/bin/env bash
# iOS simulator scenarios (rice-ui-v1 ticket 01): a real VoiceOver traversal (focus targets only, see
# ios-voiceover.sh for what is and is not captured), the XCUITest audit (audit only) and text size runs.
#   IOS_UDID  required     OUT_DIR  default docs/prototype-evidence/a11y
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
vo="$here/ios-voiceover.sh"
OUT_DIR="${OUT_DIR:-$here/../../../docs/prototype-evidence/a11y}"
mkdir -p "$OUT_DIR"
: "${IOS_UDID:?set IOS_UDID}"
export IOS_UDID
fails=0
check() { if [ "$2" = 0 ]; then echo "PASS	$1"; else echo "FAIL	$1"; fails=$((fails + 1)); fi; }
names() { cut -f2 "$1" | paste -sd'|' - | sed 's/|/ | /g'; }

{
  echo "date	$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "udid	$IOS_UDID"
  echo "device	$(xcrun simctl list devices | sed -n "s/^ *\(.*\) ($IOS_UDID).*/\1/p")"
  echo "runtime	$(xcrun simctl list runtimes | sed -n 's/^\(iOS [0-9.]* ([0-9.]* - [A-Z0-9]*)\).*/\1/p' | head -1)"
  echo "xcode	$(xcodebuild -version | paste -sd' ' -)"
  echo "maestro	$(maestro --version 2>/dev/null | tail -1)"
} >"$OUT_DIR/ios-run.tsv"

if [ -z "${SKIP_S1S2:-}" ]; then # SKIP_S1S2=1 reruns only S3 to S5 against kept S1 and S2 results
# S1 buttons, chart and table header: VoiceOver on from launch, 12 swipes right
"$vo" walk 12 "$OUT_DIR/ios-s1-walk.tsv"
echo "S1 focus order: $(names "$OUT_DIR/ios-s1-walk.tsv")"
want="Rice UI playground | Theme | Mode | Open dialog | Delete | Disabled | Build time fell from 9 to 3 minutes over 5 days | Name | Status | ms | build | success | 420"
[ "$(names "$OUT_DIR/ios-s1-walk.tsv")" = "$want" ] && r=0 || r=1
check "VoiceOver focus order is heading, five buttons, chart (once, as its summary), three column headers, then row cells" "$r"

# S2 dialog opened with VoiceOver off, walked with it on
"$vo" dialog "$OUT_DIR/ios-s2-dialog.tsv" "$OUT_DIR/ios-dialog-open.png"
echo "S2 focus order: $(names "$OUT_DIR/ios-s2-dialog.tsv")"
[ "$(head -1 "$OUT_DIR/ios-s2-dialog.tsv" | cut -f2)" = "Delete the item" ] && r=0 || r=1
check "VoiceOver starts on the dialog title when the dialog is already open" "$r"
if cut -f2 "$OUT_DIR/ios-s2-dialog.tsv" | grep -q -E '^(Theme|Mode|Open dialog|Disabled|Build time|Name|Status|ms)$'; then r=1; else r=0; fi
check "background controls and table are not reached by VoiceOver while the dialog is open" "$r"

fi

# S3 rows: list scrolled to two positions, then 9 header stops and 12 row stops (lines 11 to 22 of the TSV)
rows_pass() {
  local label=$1 scrolls=$2 tsv tree first_visible first_vo start n idx ok=0 line want
  tsv="$OUT_DIR/ios-s3-rows-$label.tsv"; tree="$OUT_DIR/ios-s3-rows-$label-tree.tsv"
  "$vo" rows "$scrolls" 21 "$tsv" "$OUT_DIR/ios-list-$label.png"
  echo "S3 $label stops after the header: $(cut -f2 "$tsv" | sed -n '11,22p' | paste -sd'|' - | sed 's/|/ | /g')"
  # first row whose top edge is below the header row (y >= 470 pt), from the hierarchy captured before VoiceOver was on
  first_visible=$(awk -F'\t' '{ split($1, a, /[][,]+/); if (a[3] + 0 >= 470 && $2 ~ /^job-[0-9]+$/) { print $2; exit } }' "$tree")
  first_vo=$(sed -n '11p' "$tsv" | cut -f2)
  # DataTable keeps one margin row on each side of the viewable range exposed so VoiceOver can move on and scroll the
  # list, so the first stop is the first visible row or the single row above it (before the fix it was up to 4 rows above).
  margin_above="job-$(( ${first_visible#job-} - 1 ))"
  if [ "$first_vo" = "$first_visible" ] || [ "$first_vo" = "$margin_above" ]; then ok=0; else ok=1; fi
  check "$label: the first row VoiceOver reaches after the header is the first visible row or the margin row above it (visible $first_visible, margin $margin_above; reached: $first_vo)" "$ok"
  # order from the first announced job name onward: job-N, neutral, ms, job-N+1 ...
  start=$(cut -f2 "$tsv" | sed -n '11,22p' | grep -n -m1 -E '^job-[0-9]+$' | cut -d: -f1 || true)
  ok=0
  if [ -z "$start" ]; then ok=1; else
    n=$(cut -f2 "$tsv" | sed -n '11,22p' | sed -n "${start}p"); n="${n#job-}"; idx=0
    while read -r line; do
      case $((idx % 3)) in
        0) want="job-$n" ;;
        1) want=neutral ;;
        2) want=$(((n * 37) % 900)); n=$((n + 1)) ;;
      esac
      [ "$line" = "$want" ] || { echo "order mismatch at stop $((idx + 1)) from the first job name: got '$line' want '$want'"; ok=1; }
      idx=$((idx + 1))
    done < <(cut -f2 "$tsv" | sed -n '11,22p' | sed -n "${start},\$p")
  fi
  check "$label: row cells are announced in order (name, status, ms) from the first announced job name" "$ok"
}
rows_pass mid 6
rows_pass end 14

# S4 audit only: XCUITest performAccessibilityAudit at the default size and at the largest accessibility size.
# The exit status is xcodebuild's; a non-zero status means the audit reported issues.
set +e
"$here/ios-audit.sh" >/dev/null 2>&1
echo "audit default: xcodebuild exit $?"
CONTENT_SIZE=accessibility-extra-extra-extra-large "$here/ios-audit.sh" >/dev/null 2>&1
echo "audit accessibility-extra-extra-extra-large: xcodebuild exit $?"
set -e

# S5 text size: largest accessibility size, main screen and dialog, labels still present in the hierarchy
"$vo" textsize accessibility-extra-extra-extra-large "$OUT_DIR/ios-axxxl"
# the table sits below the fold at this size (scrolling not driven here), so only the first screen is checked
for name in "Theme" "Mode" "Open dialog" "Delete" "Disabled" "Build time fell from 9 to 3 minutes over 5 days"; do
  grep -q -F "$name" "$OUT_DIR/ios-axxxl-main-tree.tsv" && r=0 || r=1
  check "accessibility-extra-extra-extra-large: label '$name' present in the hierarchy" "$r"
done
for name in "Delete the item" "Cancel" "Delete"; do
  grep -q -F "$name" "$OUT_DIR/ios-axxxl-dialog-tree.tsv" && r=0 || r=1
  check "accessibility-extra-extra-extra-large: dialog label '$name' present in the hierarchy" "$r"
done
# the dialog actions must lie inside the card (Cancel was clipped at the left edge before the flexWrap fix)
"$here/ios-dialog-clipping.sh" "$OUT_DIR/ios-axxxl-dialog-tree.tsv" && r=0 || r=1
check "accessibility-extra-extra-extra-large: no dialog action is clipped (frames inside the card)" "$r"
echo "failures	$fails"
[ "${STRICT:-0}" = 1 ] && [ "$fails" -gt 0 ] && exit 1
exit 0
