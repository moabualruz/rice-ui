#!/usr/bin/env bash
# VoiceOver scenarios over the catalog build (EXPO_PUBLIC_RICE_SCREEN=catalog), ticket rice-ui-v1/16, iOS simulator.
# What is captured is the element VoiceOver proposes as current (label and frame), see ios-voiceover.sh; role and hint
# wording are not, and the iOS escape gesture (a two finger Z) cannot be synthesized, so closing by gesture is covered by
# the unit test of onAccessibilityEscape and the Maestro flow, not here.
#   S8  Sheet: VoiceOver reaches the sheet heading, content and Close and never the page behind it.
#   S9  ActionMenu: every command and the section title is a stop; the page behind is not reached.
#   S11 ConfirmDialog: the title, the preview, Cancel and Confirm are stops; the page behind is not reached.
#   IOS_UDID  required     OUT_DIR  default docs/prototype-evidence/overlays
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
vo="$here/ios-voiceover.sh"
OUT_DIR="${OUT_DIR:-$here/../../../docs/prototype-evidence/overlays}"
mkdir -p "$OUT_DIR"
: "${IOS_UDID:?set IOS_UDID}"
export IOS_UDID
fails=0
check() { if [ "$2" = 0 ]; then echo "PASS	$1"; else echo "FAIL	$1"; fails=$((fails + 1)); fi; }
names() { cut -f2 "$1" | paste -sd'|' - | sed 's/|/ | /g'; }
behind='^(Rice UI native catalog|Theme: .*|Mode: .*|case default|Open filters|Delete generation|Last action: .*|Generation 42 exists)$'

"$vo" overlay Sheet "Open filters" 6 "$OUT_DIR/ios-s8-sheet.tsv"
echo "S8: $(names "$OUT_DIR/ios-s8-sheet.tsv")"
for want in "Filters" "Show only runs that failed in the last 24 hours." "Close"; do
  cut -f2 "$OUT_DIR/ios-s8-sheet.tsv" | grep -q -F -x "$want" && r=0 || r=1
  check "VoiceOver reaches '$want' in the sheet" "$r"
done
if cut -f2 "$OUT_DIR/ios-s8-sheet.tsv" | grep -q -E "$behind"; then r=1; else r=0; fi
check "the page behind the sheet is not reached while it is open" "$r"

"$vo" overlay ActionMenu "Run actions" 8 "$OUT_DIR/ios-s9-menu.tsv"
echo "S9: $(names "$OUT_DIR/ios-s9-menu.tsv")"
for want in "Open run" "Copy link" "Danger zone" "Delete run" "Close"; do
  cut -f2 "$OUT_DIR/ios-s9-menu.tsv" | grep -q -F -x "$want" && r=0 || r=1
  check "VoiceOver reaches '$want' in the menu" "$r"
done
# The menu is named by its heading, which says Run actions like its opener; the opener is behind the menu only when it is a stop after the heading.
if cut -f2 "$OUT_DIR/ios-s9-menu.tsv" | grep -q -E "$behind" || [ "$(cut -f2 "$OUT_DIR/ios-s9-menu.tsv" | grep -c -F -x 'Run actions')" != 1 ]; then r=1; else r=0; fi
check "the page behind the menu is not reached while it is open" "$r"

"$vo" overlay ConfirmDialog "Delete generation" 8 "$OUT_DIR/ios-s11-confirm.tsv"
echo "S11: $(names "$OUT_DIR/ios-s11-confirm.tsv")"
[ "$(head -1 "$OUT_DIR/ios-s11-confirm.tsv" | cut -f2)" = "Delete generation 42" ] && r=0 || r=1
check "VoiceOver starts on the dialog title" "$r"
for want in "Cancel" "Confirm"; do
  cut -f2 "$OUT_DIR/ios-s11-confirm.tsv" | grep -q -F -x "$want" && r=0 || r=1
  check "VoiceOver reaches '$want' in the confirm dialog" "$r"
done
if cut -f2 "$OUT_DIR/ios-s11-confirm.tsv" | grep -q -E "$behind"; then r=1; else r=0; fi
check "the page behind the confirm dialog is not reached while it is open" "$r"
echo "failures	$fails"
[ "${STRICT:-0}" = 1 ] && [ "$fails" -gt 0 ] && exit 1
exit 0
