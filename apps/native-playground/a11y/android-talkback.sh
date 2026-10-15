#!/usr/bin/env bash
# TalkBack traversal harness for the Android emulator (rice-ui-v1 ticket 01). Bash plus adb only.
#
# Why the emulator console: `adb shell input` events are injected and skip the system accessibility input
# filter, so TalkBack never sees them as touch exploration. `adb emu event send` writes to the emulated
# virtio touch device, which is a real input path, so TalkBack recognises its swipe and double-tap gestures.
# What was heard: TalkBack's verbose log prints each utterance as `Speaking fragment text="..."`
# (developer setting "Log output level" = VERBOSE, pref_log_level 2, set by the `prepare` command).
#
# Environment (no physical device is assumed, D4):
#   ANDROID_SERIAL  required, an emulator serial such as emulator-5554
#   ANDROID_HOME    optional, adds platform-tools to PATH
#   APP_ID          default com.moabualruz.riceuiplayground
#   SETTLE          seconds to wait after each gesture so the utterance is logged (default 2.5)
#   SCREEN_W SCREEN_H  default 1080 2400 (Pixel 7 profile)
set -euo pipefail

: "${ANDROID_SERIAL:?set ANDROID_SERIAL to the emulator serial}"
[ -n "${ANDROID_HOME:-}" ] && PATH="$ANDROID_HOME/platform-tools:$PATH"
APP_ID="${APP_ID:-com.moabualruz.riceuiplayground}"
SETTLE="${SETTLE:-2.5}"
SCREEN_W="${SCREEN_W:-1080}"
SCREEN_H="${SCREEN_H:-2400}"
TB=com.google.android.marvin.talkback
TB_SERVICE="$TB/com.google.android.marvin.talkback.TalkBackService"
TB_PREFS="/data/user_de/0/$TB/shared_prefs/${TB}_preferences.xml"

case "$ANDROID_SERIAL" in emulator-*) ;; *) echo "refusing a non-emulator serial: $ANDROID_SERIAL" >&2; exit 2 ;; esac

sx() { echo $(($1 * 32767 / SCREEN_W)); }
sy() { echo $(($1 * 32767 / SCREEN_H)); }

touch_active=0
release_touch() {
  [ "$touch_active" -eq 1 ] || return 0
  adb emu event send EV_ABS:ABS_MT_PRESSURE:0 EV_ABS:ABS_MT_TRACKING_ID:-1 EV_KEY:BTN_TOUCH:0 EV_SYN:0:0 >/dev/null
  touch_active=0
}
trap 'release_touch || true' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

touch_down() {
  touch_active=1
  adb emu event send EV_ABS:ABS_MT_SLOT:0 "EV_ABS:ABS_MT_TRACKING_ID:$((RANDOM % 60000 + 1))" "EV_ABS:ABS_MT_POSITION_X:$(sx "$1")" "EV_ABS:ABS_MT_POSITION_Y:$(sy "$2")" EV_ABS:ABS_MT_PRESSURE:512 EV_KEY:BTN_TOUCH:1 EV_SYN:0:0 >/dev/null
}

# Pressure distinguishes contact from hover on the Pixel 7 API 36 touch device.
touch() {
  local x1=$1 y1=$2 x2=$3 y2=$4 i x y
  touch_down "$x1" "$y1"
  sleep 0.04
  for i in 1 2 3 4 5 6 7 8; do
    x=$((x1 + (x2 - x1) * i / 8)); y=$((y1 + (y2 - y1) * i / 8))
    adb emu event send "EV_ABS:ABS_MT_POSITION_X:$(sx "$x")" "EV_ABS:ABS_MT_POSITION_Y:$(sy "$y")" EV_SYN:0:0 >/dev/null
    sleep 0.04
  done
  release_touch
}

next() { touch 200 $((SCREEN_H * 3 / 4)) 900 $((SCREEN_H * 3 / 4)); }
prev() { touch 900 $((SCREEN_H * 3 / 4)) 200 $((SCREEN_H * 3 / 4)); }
focus() { touch "${FOCUS_X:?}" "${FOCUS_Y:?}" "${FOCUS_X:?}" "${FOCUS_Y:?}"; }

tap() {
  touch_down 540 "$((SCREEN_H * 4 / 5))"
  sleep 0.04
  release_touch
}

double_tap() { tap; sleep 0.08; tap; }

# heard : the utterances TalkBack logged since the last mark, joined with " | "
heard() {
  adb logcat -d 2>/dev/null | sed -n 's/.*Speaking fragment text="\(.*\)", utteranceId=.*/\1/p' | paste -sd'|' - | sed 's/|/ | /g'
}
mark() { adb logcat -c; }

# step NAME ACTION : gesture, wait, print "NAME<TAB>spoken"
step() {
  mark
  "$2"
  sleep "$SETTLE"
  printf '%s\t%s\n' "$1" "$(heard)"
}

prepare() {
  adb root >/dev/null; adb wait-for-device; sleep 2
  adb shell settings delete secure enabled_accessibility_services >/dev/null || true
  adb shell am force-stop "$TB"
  adb shell "test -f '$TB_PREFS' || exit 2; if [ ! -s '$TB_PREFS' ]; then printf '%s\\n' '<map><string name=\"pref_log_level\">2</string></map>' > '$TB_PREFS'; else sed -i 's|<string name=\"pref_log_level\">[0-9]*</string>|<string name=\"pref_log_level\">2</string>|' '$TB_PREFS'; fi"
  adb shell pm grant "$TB" android.permission.POST_NOTIFICATIONS >/dev/null 2>&1 || true
  adb shell settings put secure enabled_accessibility_services "$TB_SERVICE"
  adb shell settings put secure accessibility_enabled 1
  sleep 6
}

disable() { adb shell settings delete secure enabled_accessibility_services >/dev/null || true; adb shell settings put secure accessibility_enabled 0; }

launch() {
  mark
  adb shell am force-stop "$APP_ID"
  adb shell am start -n "$APP_ID/.MainActivity" >/dev/null
  sleep 5
}

shot() { adb exec-out screencap -p >"$1"; }

# tree : visible accessibility nodes in tree order with bounds, from uiautomator
tree() {
  adb shell uiautomator dump /sdcard/ui.xml >/dev/null
  adb exec-out cat /sdcard/ui.xml | grep -o '<node [^>]*>' |
    sed -n 's/.*text="\([^"]*\)".*content-desc="\([^"]*\)".*[[:space:]]clickable="\([a-z]*\)".*bounds="\(\[[0-9,]*\]\[[0-9,]*\]\)".*/\4\ttext=\1\tdesc=\2\tclickable=\3/p' |
    grep -v -E 'text=\s+desc=\s+'
}

cmd="${1:-}"; shift || true
case "$cmd" in
  prepare) prepare ;;
  disable) disable ;;
  launch) launch ;;
  heard) heard ;;
  focus) FOCUS_X="${1:?x}" FOCUS_Y="${2:?y}" step focus focus ;;
  next) step "${1:-next}" next ;;
  prev) step "${1:-prev}" prev ;;
  activate) step "${1:-activate}" double_tap ;;
  walk) # walk COUNT : COUNT swipes to the next item, one line per step
    for i in $(seq 1 "${1:?count}"); do step "$i" next; done ;;
  shot) shot "${1:?path}" ;;
  tree) tree ;;
  *) echo "usage: $0 prepare|disable|launch|focus X Y|next|prev|activate|walk N|shot PATH|tree" >&2; exit 2 ;;
esac
