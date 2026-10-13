#!/usr/bin/env bash
# Skia versus react-native-svg for a 5,000 point line chart (ticket rice-ui-v1/20, conflict C-6). Bash, Maestro, adb and simctl.
# The app must be a release build with EXPO_PUBLIC_RICE_SCREEN=skia (ChartBenchScreen.tsx). For each platform and each
# implementation it runs RUNS fresh launches. One run: launch, reset the frame statistics, press Run, wait for the result line
# the screen prints (RICEBENCH in the device log), then read what only the outside can see:
#   Android  dumpsys gfxinfo (UI and render thread frame statistics for the run: total and janky frames, 50th, 90th, 95th and
#            99th percentile frame time) and dumpsys meminfo (TOTAL PSS in kB);
#   iOS      the app process resident memory (ps rss, kB) and its accumulated CPU time (ps time), from the host.
# The JavaScript side (init time, frame intervals of 240 redraws) is the screen's own line. Emulators and simulators only (D4).
#   PLATFORMS  default "ios android"   RUNS  default 3   POINTS  5000 (default) or 50000   IOS_UDID  ANDROID_SERIAL   OUT_DIR  default docs/prototype-evidence/charts-skia
set -euo pipefail
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
flows="$here/../.maestro"
OUT_DIR="${OUT_DIR:-$here/../../../docs/prototype-evidence/charts-skia}"
PLATFORMS="${PLATFORMS:-ios android}"
RUNS="${RUNS:-3}"
POINTS="${POINTS:-5000}"
APP=com.moabualruz.riceuiplayground
mkdir -p "$OUT_DIR"
[ -n "${ANDROID_HOME:-}" ] && PATH="$ANDROID_HOME/platform-tools:$PATH"
header() { printf 'platform\timpl\trun\tinit_ms\tmedian_ms\tp95_ms\tmax_ms\tover33\tnative_total_frames\tnative_janky\tnative_p50\tnative_p90\tnative_p95\tnative_p99\tmem_kb\tcpu_time\n'; }

for platform in $PLATFORMS; do
  tsv="$OUT_DIR/results-$platform-$POINTS.tsv"
  header >"$tsv"
  case "$platform" in
    ios) : "${IOS_UDID:?set IOS_UDID}"; device="$IOS_UDID" ;;
    android) : "${ANDROID_SERIAL:?set ANDROID_SERIAL}"; case "$ANDROID_SERIAL" in emulator-*) ;; *) echo "refusing a non-emulator serial" >&2; exit 2 ;; esac; device="$ANDROID_SERIAL" ;;
    *) echo "unknown platform $platform" >&2; exit 2 ;;
  esac
  for impl in svg skia; do
    for run in $(seq 1 "$RUNS"); do
      raw="$OUT_DIR/$platform-$impl-$POINTS-$run.txt"
      : >"$raw"
      if [ "$platform" = android ]; then adb -s "$device" logcat -c; adb -s "$device" shell am force-stop "$APP"; fi
      maestro --device "$device" test "$flows/bench-launch.yaml" >/dev/null 2>&1 || { echo "launch failed ($platform $impl $run)" >&2; continue; }
      sleep 2
      if [ "$platform" = android ]; then adb -s "$device" shell dumpsys gfxinfo "$APP" reset >/dev/null 2>&1 || true; fi
      maestro --device "$device" test -e IMPL="$impl" -e POINTS="$POINTS" "$flows/bench-run.yaml" >"$raw.maestro" 2>&1 || echo "run failed ($platform $impl $run)" >&2
      sleep 1
      line=""; total=""; janky=""; p50=""; p90=""; p95=""; p99=""; mem=""; cpu=""
      if [ "$platform" = android ]; then
        line="$(adb -s "$device" logcat -d | sed -n 's/.*RICEBENCH Result: //p' | tail -1)"
        g="$(adb -s "$device" shell dumpsys gfxinfo "$APP")"
        printf '%s\n' "$g" >>"$raw"
        total="$(printf '%s' "$g" | sed -n 's/.*Total frames rendered: \([0-9]*\).*/\1/p' | head -1)"
        janky="$(printf '%s' "$g" | sed -n 's/.*Janky frames: \([0-9]*\).*/\1/p' | head -1)"
        p50="$(printf '%s' "$g" | sed -n 's/.*50th percentile: \([0-9]*\)ms.*/\1/p' | head -1)"
        p90="$(printf '%s' "$g" | sed -n 's/.*90th percentile: \([0-9]*\)ms.*/\1/p' | head -1)"
        p95="$(printf '%s' "$g" | sed -n 's/.*95th percentile: \([0-9]*\)ms.*/\1/p' | head -1)"
        p99="$(printf '%s' "$g" | sed -n 's/.*99th percentile: \([0-9]*\)ms.*/\1/p' | head -1)"
        m="$(adb -s "$device" shell dumpsys meminfo "$APP")"
        printf '%s\n' "$m" >>"$raw"
        mem="$(printf '%s' "$m" | sed -n 's/.*TOTAL PSS: *\([0-9]*\).*/\1/p' | head -1)"
        [ -n "$mem" ] || mem="$(printf '%s' "$m" | awk '/^ *TOTAL/ {print $2; exit}')"
      else
        # The result line is on the screen: read it from the accessibility hierarchy (the simulator keeps no JavaScript console log).
        line="$(maestro --device "$device" hierarchy 2>/dev/null | jq -r '[.. | objects | select(.attributes?) | .attributes | (.accessibilityText // .text // "")] | map(select(startswith("Result: "))) | .[0] // ""' | sed 's/^Result: //')"
        pid="$(pgrep -f '\.app/RiceUIPlayground$' | head -1 || true)"
        if [ -n "$pid" ]; then
          mem="$(ps -o rss= -p "$pid" | tr -d ' ')"
          cpu="$(ps -o time= -p "$pid" | tr -d ' ')"
        fi
      fi
      printf '%s\n' "$line" >>"$raw"
      init="$(printf '%s' "$line" | sed -n 's/.* init \([0-9.]*\) ms.*/\1/p')"
      med="$(printf '%s' "$line" | sed -n 's/.* median \([0-9.]*\) ms.*/\1/p')"
      q95="$(printf '%s' "$line" | sed -n 's/.* p95 \([0-9.]*\) ms.*/\1/p')"
      mx="$(printf '%s' "$line" | sed -n 's/.* max \([0-9.]*\) ms.*/\1/p')"
      over="$(printf '%s' "$line" | sed -n 's/.*over 33 ms \([0-9]*\).*/\1/p')"
      printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$platform" "$impl" "$run" "$init" "$med" "$q95" "$mx" "$over" "$total" "$janky" "$p50" "$p90" "$p95" "$p99" "$mem" "$cpu" | tee -a "$tsv"
    done
  done
done
