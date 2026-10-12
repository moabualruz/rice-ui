#!/usr/bin/env bash
# TalkBack scenarios over the list build (EXPO_PUBLIC_RICE_SCREEN=list), ticket rice-ui-v1/18.
#   S12 selection mode: the select-all box and a row box are spoken as checkboxes with their state, the traversal runs
#       checkbox, name, value across a row, and choosing a row speaks the selection summary (a polite live region) and
#       turns the select-all state to partially checked.
# Coordinates are read with TalkBack off (uiautomator restarts it), see android-overlays-scenarios.sh. Short run: TalkBack
# is switched off at the end and its verbosity preference is restored to what it was.
#   ANDROID_SERIAL required     OUT_DIR default docs/prototype-evidence/data-display
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
tb="$here/android-talkback.sh"
OUT_DIR="${OUT_DIR:-$here/../../../docs/prototype-evidence/data-display}"
mkdir -p "$OUT_DIR"
: "${ANDROID_SERIAL:?set ANDROID_SERIAL}"
[ -n "${ANDROID_HOME:-}" ] && PATH="$ANDROID_HOME/platform-tools:$PATH"
TBPKG=com.google.android.marvin.talkback
PREFS="/data/user_de/0/$TBPKG/shared_prefs/${TBPKG}_preferences.xml"
fails=0
check() { if [ "$2" = 0 ]; then echo "PASS	$1"; else echo "FAIL	$1"; fails=$((fails + 1)); fi; }
verbosity() { adb shell "grep -o 'pref_verbosity_preset_key\">[^<]*' $PREFS" | tr -d '\r'; }
before="$(verbosity)"
restore() {
  "$tb" disable >/dev/null 2>&1 || true
  echo "verbosity preset before: ${before:-none} after: $(verbosity)" | tee "$OUT_DIR/android-verbosity.txt"
}
trap restore EXIT
nodes() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null; adb exec-out cat /sdcard/ui.xml | grep -o '<node [^>]*>'; }
coords() {
  local b
  b="$(nodes | grep -F -e "text=\"$1\"" -e "content-desc=\"$1\"" | head -1 | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p')"
  [ -n "$b" ] || { echo "no node '$1'" >&2; return 1; }
  # shellcheck disable=SC2086
  set -- $b
  echo "$((($1 + $3) / 2)) $((($2 + $4) / 2))"
}
adb wait-for-device; sleep 2
adb shell settings put system font_scale 1.0
"$tb" disable >/dev/null 2>&1 || true; sleep 2
"$tb" launch
row="$(coords "Select job-1")"
"$tb" prepare
adb logcat -c
"$tb" walk 14 | tee "$OUT_DIR/android-s12-walk.tsv"
walk="$(cat "$OUT_DIR/android-s12-walk.tsv")"
case "$walk" in *"not checked.  | Select all | Check box"*) r=0 ;; *) r=1 ;; esac
check "TalkBack speaks the select-all box as a checkbox that is not checked" "$r"
case "$walk" in *"not checked.  | Select job-1 | Check box"*) r=0 ;; *) r=1 ;; esac
check "TalkBack speaks a row box with its name and state" "$r"
case "$walk" in *"None selected"*) r=0 ;; *) r=1 ;; esac
check "the selection summary is a stop (None selected)" "$r"
adb logcat -c
# shellcheck disable=SC2086
adb shell input tap $row; sleep 3
spoken="$(heard=$("$tb" heard); echo "$heard")"
echo "after choosing job-1: $spoken" | tee "$OUT_DIR/android-s12-select.txt"
case "$spoken" in *"1 selected"*) r=0 ;; *) r=1 ;; esac
check "choosing a row speaks the selection summary (1 selected)" "$r"
# focus is on the chosen row; walk back to the header box with the previous gesture
for i in $(seq 1 14); do "$tb" prev "$i"; done >"$OUT_DIR/android-s12-after.tsv"
grep -q -i -E "(partially|mixed).*Select all|Select all.*(partially|mixed)" "$OUT_DIR/android-s12-after.tsv" && r=0 || r=1
check "the select-all state is partially checked after one row is chosen" "$r"
echo "failures	$fails"
[ "${STRICT:-0}" = 1 ] && [ "$fails" -gt 0 ] && exit 1
exit 0
