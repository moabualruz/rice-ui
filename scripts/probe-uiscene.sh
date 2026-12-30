#!/usr/bin/env bash
# Probe: can the temporary iOS 27 UIScene config plugin be removed?
#
# Copies the native playground source into a scratch directory under node_modules/.cache (so Node resolves
# the repository's installed Expo), drops the with-ios-scene-lifecycle plugin from its app.json, runs
# `expo prebuild --no-install --platform ios` and inspects the generated project:
#   - Info.plist has UIApplicationSceneManifest
#   - AppDelegate.swift adopts ExpoReactNativeFactoryProvider and references a scene delegate
# It prints PLUGIN_REMOVABLE when Expo's own template wires all of that, PLUGIN_STILL_NEEDED otherwise, and
# exits 0 either way (a failed prebuild is also reported as PLUGIN_STILL_NEEDED with the reason, because the
# plugin is only removable on positive evidence). Run it on every Expo SDK bump; remove the plugin, its
# app.json entry and this probe's expectation when it prints PLUGIN_REMOVABLE. No network, no pod install.
set -uo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
app="$root/apps/native-playground"
cache="$root/node_modules/.cache/rice-ui-probe"
expo_bin="$root/node_modules/.bin/expo"

[ -x "$expo_bin" ] || { echo "PLUGIN_STILL_NEEDED (no expo CLI at node_modules/.bin/expo; run npm ci)"; exit 0; }
mkdir -p "$cache"
scratch="$(mktemp -d "$cache/uiscene.XXXXXX")"
trap 'rm -rf "$scratch"' EXIT

for f in App.tsx app.json index.ts metro.config.js package.json tsconfig.json; do
  [ -f "$app/$f" ] && cp "$app/$f" "$scratch/$f"
done

# app.json without the plugin; node is the JSON tool here (jq is not guaranteed on every runner).
# PROBE_KEEP_PLUGIN=1 keeps the plugin: a positive control that proves the detection below can say yes.
if [ "${PROBE_KEEP_PLUGIN:-0}" = 1 ]; then
  cp -R "$app/plugins" "$scratch/plugins"
  cp "$root/templates/expo-app/plugins/with-ios-scene-lifecycle.js" "$scratch/plugins/with-ios-scene-lifecycle.js"
  node -e '
const fs = require("node:fs");
const file = process.argv[1];
const config = JSON.parse(fs.readFileSync(file, "utf8"));
config.expo.plugins = (config.expo.plugins ?? []).map((p) =>
  String(Array.isArray(p) ? p[0] : p).includes("with-ios-scene-lifecycle") ? "./plugins/with-ios-scene-lifecycle.js" : p
);
fs.writeFileSync(file, JSON.stringify(config, null, 2));
' "$scratch/app.json" || { echo "PLUGIN_STILL_NEEDED (could not rewrite app.json)"; exit 0; }
else node -e '
const fs = require("node:fs");
const file = process.argv[1];
const config = JSON.parse(fs.readFileSync(file, "utf8"));
config.expo.plugins = (config.expo.plugins ?? []).filter((p) => !String(Array.isArray(p) ? p[0] : p).includes("with-ios-scene-lifecycle"));
fs.writeFileSync(file, JSON.stringify(config, null, 2));
' "$scratch/app.json" || { echo "PLUGIN_STILL_NEEDED (could not rewrite app.json)"; exit 0; }; fi


expo_version="$(node -p 'require(process.argv[1]).version' "$root/node_modules/expo/package.json")"
log="$scratch/prebuild.log"
if ! (cd "$scratch" && CI=1 EXPO_NO_TELEMETRY=1 "$expo_bin" prebuild --no-install --platform ios --clean >"$log" 2>&1); then
  echo "probe: expo $expo_version prebuild failed; last log lines:"
  tail -n 8 "$log" | sed 's/^/  /'
  echo "PLUGIN_STILL_NEEDED (prebuild failed, no positive evidence)"
  exit 0
fi

plist="$(find "$scratch/ios" -name Info.plist -not -path '*/Pods/*' | head -n 1)"
delegate="$(find "$scratch/ios" -name AppDelegate.swift -not -path '*/Pods/*' | head -n 1)"
manifest=no; provider=no; scene=no
[ -n "$plist" ] && grep -q 'UIApplicationSceneManifest' "$plist" && manifest=yes
[ -n "$delegate" ] && grep -q 'ExpoReactNativeFactoryProvider' "$delegate" && provider=yes
{ [ -n "$plist" ] && grep -q 'SceneDelegate' "$plist"; } && scene=yes
{ [ -n "$delegate" ] && grep -q 'SceneDelegate' "$delegate"; } && scene=yes

echo "probe: generated plist=${plist#"$scratch"/} delegate=${delegate#"$scratch"/}"
echo "probe: expo $expo_version, UIApplicationSceneManifest=$manifest, ExpoReactNativeFactoryProvider=$provider, scene delegate referenced=$scene"
if [ "$manifest" = yes ] && [ "$provider" = yes ] && [ "$scene" = yes ]; then
  echo "PLUGIN_REMOVABLE"
else
  echo "PLUGIN_STILL_NEEDED"
fi
exit 0
