#!/usr/bin/env bash
# VoiceOver traversal harness for the iOS simulator (rice-ui-v1 ticket 01). Bash, simctl and Maestro only.
#
# Facts this harness rests on (measured on Xcode 27.0, iOS 27.0 simulator runtime):
#  - The simulator runtime ships VoiceOver (VoiceOverTouch.app, process "vot"). Settings > Accessibility >
#    VoiceOver has a working toggle, and the same state is reachable without the UI: write
#    VoiceOverTouchEnabled in com.apple.Accessibility, then `launchctl kickstart` the service in the device.
#  - Maestro swipes are synthesized XCTest touches. With VoiceOver on they are read as VoiceOver gestures:
#    a one-finger swipe right moves the VoiceOver cursor to the next element.
#  - Synthesized taps are NOT read as VoiceOver activation (a double tap on the focused element did nothing),
#    so activation steps run with VoiceOver off and the traversal is observed with it on.
#  - The spoken utterance is not in the log. What is recorded is the element VoiceOver proposes as current:
#    its accessibility label and frame, from the VoiceOver process log ("Proposing current element").
#    Role, state and hint wording are therefore NOT captured, and no audio is recorded.
#
#   IOS_UDID   required, a booted simulator with the playground installed
#   APP_ID     default com.moabualruz.riceuiplayground
set -euo pipefail

: "${IOS_UDID:?set IOS_UDID to a booted simulator}"
APP_ID="${APP_ID:-com.moabualruz.riceuiplayground}"
work="$(mktemp -d "${TMPDIR:-/tmp}/rice-ui-vo.XXXXXX")"
log_pid=""
log_birth=""
stop_log() {
  [ -n "$log_pid" ] || return 0
  if [ "$(ps -p "$log_pid" -o lstart= 2>/dev/null || true)" = "$log_birth" ]; then
    kill "$log_pid" 2>/dev/null || true
    for _ in $(seq 1 20); do
      kill -0 "$log_pid" 2>/dev/null || break
      sleep 0.1
    done
    if [ "$(ps -p "$log_pid" -o lstart= 2>/dev/null || true)" = "$log_birth" ]; then
      kill -KILL "$log_pid" 2>/dev/null || true
    fi
  fi
  wait "$log_pid" 2>/dev/null || true
  log_pid=""
  log_birth=""
}
trap 'stop_log; rm -rf "$work"' EXIT
sim() { xcrun simctl spawn "$IOS_UDID" "$@"; }

vo_on() {
  sim defaults write com.apple.Accessibility VoiceOverTouchEnabled -bool true
  sim launchctl kickstart -k system/com.apple.VoiceOverTouch >/dev/null 2>&1 || true
  
  for _ in $(seq 1 20); do
    sim launchctl list | grep -q -E '^[0-9]+[[:space:]]+[0-9-]+[[:space:]]+com.apple.VoiceOverTouch$' && return 0
    sleep 0.5
  done
  echo "VoiceOver did not start" >&2; return 1
}
vo_off() { sim defaults write com.apple.Accessibility VoiceOverTouchEnabled -bool false; sleep 3; }
vo_running() { sim launchctl list | grep -E 'com.apple.VoiceOverTouch$' | awk '{print $1}'; }

# flow_header : the head of a Maestro flow for the playground
flow_header() { printf 'appId: %s\n---\n' "$APP_ID"; }
swipe_right() { printf -- '- swipe:\n    start: "20%%,70%%"\n    end: "80%%,70%%"\n    duration: 100\n- waitForAnimationToEnd:\n    timeout: 1500\n'; }
swipe_left() { printf -- '- swipe:\n    start: "80%%,70%%"\n    end: "20%%,70%%"\n    duration: 100\n- waitForAnimationToEnd:\n    timeout: 1500\n'; }

# run_observed FLOW OUT : run a Maestro flow while recording the VoiceOver cursor targets as TSV
run_observed() {
  local flow=$1 out=$2 status=0
  xcrun simctl spawn "$IOS_UDID" log stream --level debug --style compact --predicate 'process == "vot"' >"$work/vot.log" 2>&1 &
  log_pid=$!
  log_birth="$(ps -p "$log_pid" -o lstart= 2>/dev/null || true)"
  if [ -z "$log_birth" ]; then
    cp "$work/vot.log" "${out%.tsv}-vot.log"
    echo "Could not bind the owned log process" >&2
    return 1
  fi
  printf 'owned-log-pid\t%s\nbirth\t%s\ndevice\t%s\n' "$log_pid" "$log_birth" "$IOS_UDID"
  sleep 2
  maestro --device "$IOS_UDID" test "$flow" >"$work/maestro.log" 2>&1 || status=$?
  sleep 3
  stop_log
  sed -nE 's/^[0-9-]+ ([0-9:.]+) .*Proposing current element: VOTElement 0x[0-9a-f]+ \{ <AXUIElement: 0x[0-9a-f]+> \} (.*) \{\{([0-9.]+), ([0-9.]+)\}, \{([0-9.]+), ([0-9.]+)\}\} (.*)$/\1\t\2\t\3,\4,\5,\6\t\7/p' "$work/vot.log" >"$out"
  cp "$work/vot.log" "${out%.tsv}-vot.log"
  cp "$work/maestro.log" "${out%.tsv}-maestro.log"
  return "$status"
}

# tree OUT : accessibility labels in tree order with bounds, from the Maestro hierarchy (VoiceOver off)
tree() {
  maestro --device "$IOS_UDID" hierarchy 2>/dev/null |
    jq -r '[.. | objects | select(.attributes? and (.attributes.accessibilityText // "") != "") | "\(.attributes.bounds)\t\(.attributes.accessibilityText)"] | .[]'
}

launch_flow() { flow_header; printf -- '- launchApp:\n    clearState: true\n- waitForAnimationToEnd:\n    timeout: 5000\n- extendedWaitUntil:\n    visible: "Open dialog"\n    timeout: 20000\n'; }

cmd="${1:-}"; shift || true
case "$cmd" in
  on) vo_on; vo_running ;;
  off) vo_off ;;
  state) echo "vot pid: $(vo_running)" ;;
  walk) # walk COUNT OUT : launch with VoiceOver on, COUNT swipes right, TSV of cursor targets
    count=${1:?count}; out=${2:?out file}
    vo_off
    { launch_flow; printf -- '- waitForAnimationToEnd:\n    timeout: 3000\n'; } >"$work/pre.yaml"
    maestro --device "$IOS_UDID" test "$work/pre.yaml" >"$work/pre.log" 2>&1 || { tail -5 "$work/pre.log"; exit 1; }
    vo_on; sleep 4
    { flow_header; for _ in $(seq 1 "$count"); do swipe_right; done; } >"$work/walk.yaml"
    run_observed "$work/walk.yaml" "$out"
    vo_off
    ;;
  rows) # rows SCROLLS COUNT OUT SHOT : scroll the list with VoiceOver off, then walk COUNT stops with it on
    scrolls=${1:?scrolls}; count=${2:?count}; out=${3:?out file}; shot=${4:?screenshot}
    vo_off
    { launch_flow; for _ in $(seq 1 "$scrolls"); do printf -- '- swipe:\n    start: "50%%,80%%"\n    end: "50%%,55%%"\n    duration: 150\n'; done; printf -- '- waitForAnimationToEnd:\n    timeout: 3000\n'; } >"$work/pre.yaml"
    maestro --device "$IOS_UDID" test "$work/pre.yaml" >"$work/pre.log" 2>&1 || { tail -5 "$work/pre.log"; exit 1; }
    xcrun simctl io "$IOS_UDID" screenshot "$shot" >/dev/null 2>&1
    tree >"${out%.tsv}-tree.tsv"
    vo_on; sleep 4
    { flow_header; for _ in $(seq 1 "$count"); do swipe_right; done; } >"$work/walk.yaml"
    run_observed "$work/walk.yaml" "$out"
    vo_off
    ;;
  dialog) # dialog OUT SHOT : open the dialog with VoiceOver off, walk it with VoiceOver on (7 right, 2 left)
    out=${1:?out file}; shot=${2:?screenshot}
    vo_off
    { launch_flow; printf -- '- tapOn: "Open dialog"\n- waitForAnimationToEnd:\n    timeout: 3000\n- extendedWaitUntil:\n    visible: "Delete the item"\n    timeout: 10000\n'; } >"$work/pre.yaml"
    maestro --device "$IOS_UDID" test "$work/pre.yaml" >"$work/pre.log" 2>&1 || { tail -5 "$work/pre.log"; exit 1; }
    xcrun simctl io "$IOS_UDID" screenshot "$shot" >/dev/null 2>&1
    tree >"${out%.tsv}-tree.tsv"
    vo_on; sleep 4
    { flow_header; for _ in $(seq 1 7); do swipe_right; done; for _ in 1 2; do swipe_left; done; } >"$work/walk.yaml"
    run_observed "$work/walk.yaml" "$out"
    vo_off
    ;;
  textsize) # textsize SIZE PREFIX : screenshots and label dumps of the main screen and the dialog at a content size
    size=${1:?content size}; prefix=${2:?path prefix}
    vo_off
    xcrun simctl ui "$IOS_UDID" content_size "$size"
    { launch_flow; printf -- '- waitForAnimationToEnd:\n    timeout: 3000\n'; } >"$work/pre.yaml"
    maestro --device "$IOS_UDID" test "$work/pre.yaml" >"$work/pre.log" 2>&1 || { tail -5 "$work/pre.log"; exit 1; }
    xcrun simctl io "$IOS_UDID" screenshot "$prefix-main.png" >/dev/null 2>&1
    tree >"$prefix-main-tree.tsv"
    { flow_header; printf -- '- tapOn: "Open dialog"\n- waitForAnimationToEnd:\n    timeout: 3000\n'; } >"$work/dlg.yaml"
    maestro --device "$IOS_UDID" test "$work/dlg.yaml" >"$work/dlg.log" 2>&1 || { tail -5 "$work/dlg.log"; }
    xcrun simctl io "$IOS_UDID" screenshot "$prefix-dialog.png" >/dev/null 2>&1
    tree >"$prefix-dialog-tree.tsv"
    xcrun simctl ui "$IOS_UDID" content_size large
    ;;
  forms-status) # forms-status COUNT OUT : the forms build (EXPO_PUBLIC_RICE_SCREEN=forms), Status view opened with VoiceOver off, COUNT swipes right with it on
    count=${1:?count}; out=${2:?out file}
    vo_off
    { flow_header; printf -- '- launchApp:\n    clearState: true\n- extendedWaitUntil:\n    visible: "Rice UI forms"\n    timeout: 20000\n- tapOn: "Status"\n- waitForAnimationToEnd:\n    timeout: 3000\n'; } >"$work/pre.yaml"
    maestro --device "$IOS_UDID" test "$work/pre.yaml" >"$work/pre.log" 2>&1 || { tail -5 "$work/pre.log"; exit 1; }
    vo_on; sleep 4
    { flow_header; for _ in $(seq 1 "$count"); do swipe_right; done; } >"$work/walk.yaml"
    run_observed "$work/walk.yaml" "$out"
    vo_off
    ;;
  overlay) # overlay COMPONENT TRIGGER COUNT OUT : the catalog build (EXPO_PUBLIC_RICE_SCREEN=catalog), COMPONENT selected and its TRIGGER pressed with VoiceOver off, COUNT swipes right with it on
    component=${1:?component}; trigger=${2:?trigger}; count=${3:?count}; out=${4:?out file}
    vo_off
    { flow_header; printf -- '- launchApp:\n    clearState: true\n- extendedWaitUntil:\n    visible: "Rice UI native catalog"\n    timeout: 20000\n- tapOn: "^%s$"\n- tapOn: "%s"\n- waitForAnimationToEnd:\n    timeout: 3000\n' "$component" "$trigger"; } >"$work/pre.yaml"
    maestro --device "$IOS_UDID" test "$work/pre.yaml" >"$work/pre.log" 2>&1 || { tail -5 "$work/pre.log"; exit 1; }
    vo_on; sleep 4
    { flow_header; for _ in $(seq 1 "$count"); do swipe_right; done; } >"$work/walk.yaml"
    run_observed "$work/walk.yaml" "$out"
    vo_off
    ;;
  list) # list COUNT OUT : the list build (EXPO_PUBLIC_RICE_SCREEN=list), COUNT swipes right with VoiceOver on from launch
    count=${1:?count}; out=${2:?out file}
    vo_off
    { flow_header; printf -- '- launchApp:\n    clearState: true\n- extendedWaitUntil:\n    visible: "Rice UI lists"\n    timeout: 20000\n- waitForAnimationToEnd:\n    timeout: 3000\n'; } >"$work/pre.yaml"
    maestro --device "$IOS_UDID" test "$work/pre.yaml" >"$work/pre.log" 2>&1 || { tail -5 "$work/pre.log"; exit 1; }
    vo_on; sleep 4
    { flow_header; for _ in $(seq 1 "$count"); do swipe_right; done; } >"$work/walk.yaml"
    run_observed "$work/walk.yaml" "$out"
    vo_off
    ;;
  tree) vo_off; tree ;;
  *) echo "usage: $0 on|off|state|walk COUNT OUT|rows SCROLLS COUNT OUT SHOT|dialog OUT SHOT|textsize SIZE PREFIX|forms-status COUNT OUT|overlay COMPONENT TRIGGER COUNT OUT|list COUNT OUT|tree" >&2; exit 2 ;;
esac
