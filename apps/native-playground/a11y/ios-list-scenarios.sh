#!/usr/bin/env bash
# VoiceOver scenario over the list build (EXPO_PUBLIC_RICE_SCREEN=list), ticket rice-ui-v1/18, iOS simulator.
#   S12 selection mode: the traversal is the status lines, the selection summary, the select-all box, the two column headers,
#       then per row the box, the name and the value, in that order. Only the focus target (label and frame) is captured, see
#       ios-voiceover.sh; the checked state is asserted by the unit tests and the Maestro list flow.
#   IOS_UDID required     OUT_DIR default docs/prototype-evidence/data-display
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
vo="$here/ios-voiceover.sh"
OUT_DIR="${OUT_DIR:-$here/../../../docs/prototype-evidence/data-display}"
mkdir -p "$OUT_DIR"
: "${IOS_UDID:?set IOS_UDID}"
export IOS_UDID
fails=0
check() { if [ "$2" = 0 ]; then echo "PASS	$1"; else echo "FAIL	$1"; fails=$((fails + 1)); fi; }
"$vo" list 16 "$OUT_DIR/ios-s12-walk.tsv"
got="$(cut -f2 "$OUT_DIR/ios-s12-walk.tsv" | paste -sd'|' - | sed 's/|/ | /g')"
echo "S12: $got"
want="Rice UI lists | Loaded 6 of 12 | Refreshed 0 times | Export selection (0) | None selected | Select all | Name | ms | Select job-1 | job-1 | 100 | Select job-2 | job-2 | 137 | Select job-3 | job-3 | 174"
[ "$got" = "$want" ] && r=0 || r=1
check "VoiceOver order: heading, status lines, summary, select all, headers, then box, name and value per row" "$r"
echo "failures	$fails"
[ "${STRICT:-0}" = 1 ] && [ "$fails" -gt 0 ] && exit 1
exit 0
