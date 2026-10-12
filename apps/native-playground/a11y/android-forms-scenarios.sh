#!/usr/bin/env bash
# TalkBack scenarios over the forms build (EXPO_PUBLIC_RICE_SCREEN=forms), tickets rice-ui-v1/15 and 19.
#   S6 status vocabulary: every status component is one stop whose spoken text carries the state and the absolute time.
#   S7 inline error: typing one character into the required Display name field is followed by the error being spoken
#      (a polite live region on Android).
# Needs a booted emulator with the forms build installed; ANDROID_SERIAL is required (see android-talkback.sh).
#   OUT_DIR  default docs/prototype-evidence/forms
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
tb="$here/android-talkback.sh"
OUT_DIR="${OUT_DIR:-$here/../../../docs/prototype-evidence/forms}"
mkdir -p "$OUT_DIR"
: "${ANDROID_SERIAL:?set ANDROID_SERIAL}"
[ -n "${ANDROID_HOME:-}" ] && PATH="$ANDROID_HOME/platform-tools:$PATH"
fails=0
check() { if [ "$2" = 0 ]; then echo "PASS	$1"; else echo "FAIL	$1"; fails=$((fails + 1)); fi; }

"$tb" prepare
adb shell settings put system font_scale 1.0

# S6: open the Status view (the fifth button), walk the components
"$tb" launch
for _ in 1 2 3 4 5; do "$tb" next x >/dev/null; done
"$tb" activate open-status >/dev/null
"$tb" walk 22 >"$OUT_DIR/android-s6-status.tsv"
cat "$OUT_DIR/android-s6-status.tsv"
grep -q -F $'\tStale, observed 3 hours ago, 2026-10-12 11:00:00 UTC, budget 5 minutes' "$OUT_DIR/android-s6-status.tsv" && r=0 || r=1
check "TalkBack speaks the stale freshness badge with the state, the relative and the absolute time and the budget" "$r"
grep -q -F $'\tUnknown, never observed, budget 5 minutes' "$OUT_DIR/android-s6-status.tsv" && r=0 || r=1
check "TalkBack speaks a never observed source as unknown, not as a time" "$r"
grep -q -F $'\tFailed jobs, Unavailable' "$OUT_DIR/android-s6-status.tsv" && r=0 || r=1
check "an unavailable metric is spoken as unavailable, never as zero" "$r"
grep -q -E $'^[0-9]+\tFresh$|^[0-9]+\tStale$' "$OUT_DIR/android-s6-status.tsv" && r=1 || r=0
check "the badge inside a status element is not a stop of its own (no bare state word stops)" "$r"

# S7: Controls view, focus Display name, type one character
"$tb" launch
"$tb" next a >/dev/null; "$tb" next b >/dev/null
"$tb" activate open-controls >/dev/null
"$tb" next c >/dev/null; "$tb" next d >/dev/null; "$tb" next e >/dev/null
"$tb" walk 1 >"$OUT_DIR/android-s7-field.tsv"
cat "$OUT_DIR/android-s7-field.tsv"
grep -q -F $'\tDisplay name, required | Edit box. Shown next to your work.' "$OUT_DIR/android-s7-field.tsv" && r=0 || r=1
check "the field is spoken as label, required, role and the description as its hint" "$r"
"$tb" activate focus-input >/dev/null
adb logcat -c
adb shell input text x
sleep 4
heard="$("$tb" heard)"
echo "typed x: $heard" | tee "$OUT_DIR/android-s7-error.txt"
case "$heard" in *"Use at least 2 characters."*) r=0 ;; *) r=1 ;; esac
check "typing one character makes TalkBack speak the inline error (live region)" "$r"
echo "failures	$fails"
[ "${STRICT:-0}" = 1 ] && [ "$fails" -gt 0 ] && exit 1
exit 0
