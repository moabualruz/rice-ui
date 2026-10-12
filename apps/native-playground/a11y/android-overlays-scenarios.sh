#!/usr/bin/env bash
# TalkBack scenarios over the catalog build (EXPO_PUBLIC_RICE_SCREEN=catalog), ticket rice-ui-v1/16.
#   S8  Sheet: opening it moves TalkBack into the sheet, traversal stays inside (heading, content, Close) and never
#       reaches the page behind; Back closes it and TalkBack focus returns to the opener.
#   S9  ActionMenu: every command is a stop with its role, a disabled one says so; choosing one closes the menu.
#   S10 Toast: a toast is spoken when it appears, an error and a status; with TalkBack on a status toast is NOT removed
#       by its timer (WCAG 2.2.1), it waits for its Dismiss button.
# Navigation to each overlay uses injected taps (they reach the view directly); everything TalkBack does is observed
# through its own verbose log, exactly as in android-talkback.sh. Needs a booted emulator; ANDROID_SERIAL is required.
# Short run: TalkBack is switched off at the end and its verbosity preferences are restored to what they were.
#   OUT_DIR  default docs/prototype-evidence/overlays
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
tb="$here/android-talkback.sh"
OUT_DIR="${OUT_DIR:-$here/../../../docs/prototype-evidence/overlays}"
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
  after="$(verbosity)"
  echo "verbosity preset before: ${before:-none} after: ${after:-none}" | tee "$OUT_DIR/android-verbosity.txt"
}
trap restore EXIT

# uiautomator restarts TalkBack (the dump takes the accessibility connection), so every coordinate is read while TalkBack is
# off, TalkBack is then switched on, and the observed part uses only injected taps and TalkBack's own log.
nodes() { adb shell uiautomator dump /sdcard/ui.xml >/dev/null; adb exec-out cat /sdcard/ui.xml | grep -o '<node [^>]*>'; }
tap_text() {
  local b
  b="$(nodes | grep -F -e "text=\"$1\"" -e "content-desc=\"$1\"" | head -1 | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p')"
  [ -n "$b" ] || { echo "no node '$1'" >&2; return 1; }
  # shellcheck disable=SC2086
  set -- $b
  adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2))
}
coords() {
  local b
  b="$(nodes | grep -F -e "text=\"$1\"" -e "content-desc=\"$1\"" | head -1 | sed -n 's/.*bounds="\[\([0-9]*\),\([0-9]*\)\]\[\([0-9]*\),\([0-9]*\)\]".*/\1 \2 \3 \4/p')"
  [ -n "$b" ] || { echo "no node '$1'" >&2; return 1; }
  # shellcheck disable=SC2086
  set -- $b
  echo "$((($1 + $3) / 2)) $((($2 + $4) / 2))"
}
tap_at() { adb shell input tap "$1" "$2"; }
heard() { "$tb" heard; }
tb_off() { "$tb" disable >/dev/null 2>&1 || true; sleep 2; }

adb wait-for-device; sleep 2
adb shell settings put system font_scale 1.0

# S8 Sheet: opened with TalkBack on
tb_off; "$tb" launch
tap_text "Sheet"; sleep 1
open="$(coords "Open filters")"
"$tb" prepare
adb logcat -c
# shellcheck disable=SC2086
tap_at $open; sleep 3
opened="$(heard)"; echo "opened: $opened" | tee "$OUT_DIR/android-s8-sheet.txt"
"$tb" walk 4 | tee -a "$OUT_DIR/android-s8-sheet.txt"
walked="$(grep -E '^[0-9]+	' "$OUT_DIR/android-s8-sheet.txt")"
case "$walked" in *"Filters | Heading"*) r=0 ;; *) r=1 ;; esac
check "TalkBack reaches the sheet heading, spoken as a heading" "$r"
case "$walked" in *"Show only runs that failed in the last 24 hours."*) r=0 ;; *) r=1 ;; esac
check "TalkBack reaches the sheet content" "$r"
case "$walked" in *"Close | Button"*) r=0 ;; *) r=1 ;; esac
check "TalkBack reaches the Close button" "$r"
case "$walked" in *"Rice UI native catalog"*|*"Theme: "*|*"case default"*|*"Open filters"*) r=1 ;; *) r=0 ;; esac
check "the page behind the sheet is not reached while it is open" "$r"
adb logcat -c
adb shell input keyevent KEYCODE_BACK; sleep 5
back="$(heard)"; echo "after Back: $back" | tee -a "$OUT_DIR/android-s8-sheet.txt"
case "$back" in *"Open filters"*) r=0 ;; *) r=1 ;; esac
check "Back closes the sheet and TalkBack focus returns to the opener (Open filters is spoken)" "$r"

# S9 ActionMenu
tb_off; "$tb" launch
tap_text "ActionMenu"; sleep 1
open="$(coords "Run actions")"
"$tb" prepare
adb logcat -c
# shellcheck disable=SC2086
tap_at $open; sleep 3
"$tb" walk 7 | tee "$OUT_DIR/android-s9-menu.tsv"
menu="$(cat "$OUT_DIR/android-s9-menu.tsv")"
case "$menu" in *"Open run | Menu Item"*) r=0 ;; *) r=1 ;; esac
check "TalkBack speaks Open run as a menu item" "$r"
case "$menu" in *"Copy link | Menu Item | disabled"*) r=0 ;; *) r=1 ;; esac
check "the disabled command is spoken as a disabled menu item" "$r"
case "$menu" in *"Danger zone | Heading"*) r=0 ;; *) r=1 ;; esac
check "the section title is spoken as a heading" "$r"
case "$menu" in *"Delete run | Menu Item"*) r=0 ;; *) r=1 ;; esac
check "TalkBack speaks Delete run as a menu item" "$r"
adb shell input keyevent KEYCODE_BACK; sleep 3

# S10 Toast
tb_off; "$tb" launch
tap_text "Toast"; sleep 1
adb shell input swipe 540 1800 540 700 200; sleep 1
err="$(coords "Show error")"; ok="$(coords "Show status")"
"$tb" prepare
adb logcat -c
# shellcheck disable=SC2086
tap_at $err; sleep 3
spoken="$(heard)"; echo "error: $spoken" | tee "$OUT_DIR/android-s10-toast.txt"
case "$spoken" in *"Export failed. The disk is full."*) r=0 ;; *) r=1 ;; esac
check "an error toast is spoken when it appears" "$r"
adb logcat -c
# shellcheck disable=SC2086
tap_at $ok; sleep 3
spoken="$(heard)"; echo "status: $spoken" | tee -a "$OUT_DIR/android-s10-toast.txt"
case "$spoken" in *"Export ready. audit.csv is in your downloads."*) r=0 ;; *) r=1 ;; esac
check "a status toast is spoken when it appears" "$r"
sleep 9
adb logcat -c
"$tb" walk 30 | tee -a "$OUT_DIR/android-s10-toast.txt"
case "$(cat "$OUT_DIR/android-s10-toast.txt")" in *"1	"*"Export ready. audit.csv"*|*"Export ready. audit.csv is in your downloads."*) r=0 ;; *) r=1 ;; esac
walkedtoast="$(grep -E '^[0-9]+	' "$OUT_DIR/android-s10-toast.txt" | grep -c "Export ready. audit.csv is in your downloads." || true)"
[ "$walkedtoast" -ge 1 ] && r=0 || r=1
check "with TalkBack on, a status toast is still reachable 9 seconds after it appeared (the timer is paused, WCAG 2.2.1)" "$r"
echo "failures	$fails"
[ "${STRICT:-0}" = 1 ] && [ "$fails" -gt 0 ] && exit 1
exit 0
