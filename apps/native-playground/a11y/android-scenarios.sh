#!/usr/bin/env bash
# Android TalkBack scenarios over the playground screens (rice-ui-v1 ticket 01). Output: TSV files and
# screenshots in OUT_DIR. Needs a booted emulator with the playground installed (see android-talkback.sh).
#   ANDROID_SERIAL  required   OUT_DIR  default docs/prototype-evidence/a11y
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
tb="$here/android-talkback.sh"
OUT_DIR="${OUT_DIR:-$here/../../../docs/prototype-evidence/a11y}"
mkdir -p "$OUT_DIR"
: "${ANDROID_SERIAL:?set ANDROID_SERIAL}"
[ -n "${ANDROID_HOME:-}" ] && PATH="$ANDROID_HOME/platform-tools:$PATH"
fails=0
check() { # check DESCRIPTION CONDITION(0 = pass)
  if [ "$2" = 0 ]; then echo "PASS	$1"; else echo "FAIL	$1"; fails=$((fails + 1)); fi
}

{
  echo "date	$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "serial	$ANDROID_SERIAL"
  echo "avd	$(adb emu avd name | head -1 | tr -d '\r')"
  echo "build	$(adb shell getprop ro.build.fingerprint | tr -d '\r')"
  echo "talkback	$(adb shell dumpsys package com.google.android.marvin.talkback | sed -n 's/.*versionName=//p' | head -1 | tr -d '\r')"
  echo "app	$(adb shell dumpsys package com.moabualruz.riceuiplayground | sed -n 's/.*versionName=//p' | head -1 | tr -d '\r')"
  echo "font_scale	$(adb shell settings get system font_scale | tr -d '\r')"
} >"$OUT_DIR/android-run.tsv"

"$tb" prepare
adb shell settings put system font_scale 1.0

# S1 Buttons and heading: names, roles, state, in traversal order
"$tb" launch
{
  echo "# S1 buttons: on launch TalkBack announces the window and focuses the first control; prev reaches the heading"
  printf 'launch\t%s\n' "$("$tb" heard)"
  "$tb" prev heading-from-first
  for i in 1 2 3 4 5; do "$tb" next "next-$i"; done
} >"$OUT_DIR/android-s1-buttons.tsv"
cat "$OUT_DIR/android-s1-buttons.tsv"

# S2 Dialog: open from the trigger, traverse inside, background unreachable, Back returns focus to the trigger
"$tb" launch
"$tb" next >/dev/null; "$tb" next >/dev/null
{
  echo "# S2 dialog: trigger is 'Open dialog'"
  "$tb" activate open-dialog
  "$tb" shot "$OUT_DIR/android-dialog-open.png"
  for i in 1 2 3 4 5 6 7; do "$tb" next "dialog-next-$i"; done
  adb logcat -c
  adb shell input keyevent KEYCODE_BACK
  sleep 3
  printf 'back\t%s\n' "$(adb logcat -d | sed -n 's/.*Speaking fragment text="\(.*\)", utteranceId=.*/\1/p' | paste -sd'|' - | sed 's/|/ | /g')"
} >"$OUT_DIR/android-s2-dialog.tsv"
cat "$OUT_DIR/android-s2-dialog.tsv"
grep -q -E $'^back\t.*Open dialog' "$OUT_DIR/android-s2-dialog.tsv" && r=0 || r=1
check "Back from the dialog returns focus to the Open dialog trigger" "$r"
if grep -E $'^dialog-next-' "$OUT_DIR/android-s2-dialog.tsv" | grep -q -E $'\t(Theme|Mode|Open dialog)( |$)'; then r=1; else r=0; fi
check "background controls (Theme, Mode, Open dialog) are not reached inside the dialog" "$r"

# S3 DataTable: sort header, then 200 rows scrolled through FlashList recycling
"$tb" launch
{
  echo "# S3 table header: Name is the sixth stop after Theme"
  for i in 1 2 3 4 5 6; do "$tb" next "to-header-$i"; done
  "$tb" activate sort-name-asc
  "$tb" activate sort-name-desc
  "$tb" prev after-sort-prev
  "$tb" next after-sort-name
} >"$OUT_DIR/android-s3-header.tsv"
cat "$OUT_DIR/android-s3-header.tsv"
"$tb" shot "$OUT_DIR/android-after-sort.png"
"$tb" tree >"$OUT_DIR/android-after-sort-tree.tsv"
# the sort itself works: descending by Name puts "test" first
first_row=$(grep -E 'text=(build|lint|deploy|test|job-0)\b' "$OUT_DIR/android-after-sort-tree.tsv" | head -1)
case "$first_row" in *text=test*) r=0 ;; *) r=1 ;; esac
check "pressing the Name header twice sorts descending (first row is test)" "$r"
if grep -E $'^sort-name-(asc|desc)\t' "$OUT_DIR/android-s3-header.tsv" | grep -q -i -E 'ascending|descending|sorted'; then r=0; else r=1; fi
check "activating the Name header announces the new sort state" "$r"
if grep -E $'^after-sort-name\t' "$OUT_DIR/android-s3-header.tsv" | grep -q -i -E 'ascending|descending|sorted'; then r=0; else r=1; fi
check "the sorted Name header announces its sort state when focused again" "$r"

# rows_pass LABEL SWIPES : scroll the list by SWIPES, walk Mode..ms (8 stops) then 12 row stops, check order
rows_pass() {
  local label=$1 swipes=$2 i n idx ok=0 line want
  "$tb" launch
  for _ in $(seq 1 "$swipes"); do adb shell input swipe 540 1800 540 1250 120; sleep 0.25; done
  sleep 1
  "$tb" tree >"$OUT_DIR/android-s3-$label-tree.tsv"
  "$tb" shot "$OUT_DIR/android-list-$label.png"
  {
    echo "# S3 rows, list scrolled with $swipes swipes (204 rows through FlashList): stops 1-8 are Mode..ms, 9-20 are rows"
    for i in $(seq 1 20); do "$tb" next "stop-$i"; done
  } >"$OUT_DIR/android-s3-rows-$label.tsv"
  cat "$OUT_DIR/android-s3-rows-$label.tsv"
  n=$(grep -E $'^stop-9\t' "$OUT_DIR/android-s3-rows-$label.tsv" | cut -f2 | sed -E 's/ \| .*//; s/, (row [0-9]+, )?column [0-9]+$//')
  n="${n#job-}"
  idx=0
  for line in $(grep -E $'^stop-(9|1[0-9]|20)\t' "$OUT_DIR/android-s3-rows-$label.tsv" | cut -f2 | sed -E 's/ \| .*//; s/, (row [0-9]+, )?column [0-9]+$//' | tr ' ' '_'); do
    case $((idx % 3)) in
      0) want="job-$n" ;;
      1) want=neutral ;;
      2) want=$(((n * 37) % 900)); n=$((n + 1)) ;;
    esac
    [ "$line" = "$want" ] || { echo "order mismatch at row stop $((idx + 1)): got '$line' want '$want'"; ok=1; }
    idx=$((idx + 1))
  done
  # every announced job name must be a row the accessibility tree lists with a positive visible height
  while read -r line; do
    grep -E "text=$line\b" "$OUT_DIR/android-s3-$label-tree.tsv" >/dev/null || { echo "announced $line is not in the accessibility tree dump"; ok=1; }
  done < <(grep -E $'^stop-(9|1[0-9]|20)\t' "$OUT_DIR/android-s3-rows-$label.tsv" | cut -f2 | sed -E 's/ \| .*//; s/, (row [0-9]+, )?column [0-9]+$//' | grep -E '^job-')
  check "rows announced in visual order (name, status, ms), list scrolled with $swipes swipes" "$ok"
  # Each cell is a focus stop whose label names its position (DataTable cellLabel): "job-N, row R, column 1" on the first cell (the
  # header is row 1 and job-N is data index N + 4, so R = N + 6), "column 2" and "column 3" on the next two, then "row R+1, column 1"
  # (ticket rice-ui-v1/18). TalkBack's own collection announcements are not used, see the DataTable comment.
  first=$(grep -E $'^stop-9\t' "$OUT_DIR/android-s3-rows-$label.tsv" | cut -f2 | sed -E 's/ \| .*//; s/, (row [0-9]+, )?column [0-9]+$//'); first="${first#job-}"
  pos=0
  grep -E $'^stop-9\t' "$OUT_DIR/android-s3-rows-$label.tsv" | grep -q -E "row $((first + 6)), column 1" || pos=1
  grep -E $'^stop-10\t' "$OUT_DIR/android-s3-rows-$label.tsv" | grep -q -E "column 2" || pos=1
  grep -E $'^stop-11\t' "$OUT_DIR/android-s3-rows-$label.tsv" | grep -q -E "column 3" || pos=1
  grep -E $'^stop-12\t' "$OUT_DIR/android-s3-rows-$label.tsv" | grep -q -E "row $((first + 7)), column 1" || pos=1
  check "TalkBack speaks row and column for the cells (first row job-$first is row $((first + 6)); list scrolled with $swipes swipes)" "$pos"
}
rows_pass mid 5
rows_pass end 12

# S4 chart: announced once, no per-point stops
"$tb" launch
{
  echo "# S4 chart: from the Name header, prev lands on the chart; prev again lands on Disabled"
  for i in 1 2 3 4 5 6; do "$tb" next "to-header-$i"; done
  "$tb" prev chart
  "$tb" prev before-chart
} >"$OUT_DIR/android-s4-chart.tsv"
cat "$OUT_DIR/android-s4-chart.tsv"
grep -q -E $'^chart\tBuild time fell from 9 to 3 minutes over 5 days$' "$OUT_DIR/android-s4-chart.tsv" && r=0 || r=1
check "the chart is announced once, as its text summary, with no per-point stops (Name header, chart, Disabled)" "$r"
grep -q -E $'^before-chart\tDisabled' "$OUT_DIR/android-s4-chart.tsv" && r=0 || r=1
check "the stop before the chart is the Disabled button" "$r"

# S5 text scale 2.0
adb shell settings put system font_scale 2.0
sleep 2
"$tb" launch
"$tb" shot "$OUT_DIR/android-fontscale2-main.png"
"$tb" tree >"$OUT_DIR/android-fontscale2-tree.tsv"
"$tb" next >/dev/null; "$tb" next >/dev/null
"$tb" activate open-dialog >/dev/null
"$tb" shot "$OUT_DIR/android-fontscale2-dialog.png"
"$tb" tree >>"$OUT_DIR/android-fontscale2-tree.tsv"
adb shell input keyevent KEYCODE_BACK
adb shell settings put system font_scale 1.0
for name in Theme Mode "Open dialog" Delete Disabled "Delete the item" Cancel; do
  grep -q -E "(text|desc)=$name\b" "$OUT_DIR/android-fontscale2-tree.tsv" && r=0 || r=1
  check "font scale 2.0: accessible name '$name' present in the accessibility tree" "$r"
done
echo "failures	$fails"
"$tb" disable
[ "${STRICT:-0}" = 1 ] && [ "$fails" -gt 0 ] && exit 1
exit 0
