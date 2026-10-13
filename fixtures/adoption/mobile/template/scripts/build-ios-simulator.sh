#!/usr/bin/env bash
set -euo pipefail

[ "$(uname -s)" = Darwin ] || { printf '%s\n' 'iOS simulator builds require macOS.' >&2; exit 1; }
if command -v eas >/dev/null 2>&1; then
  printf '%s\n' 'Remove EAS from PATH before building this template.' >&2
  exit 1
fi
command -v xcodebuild >/dev/null
command -v pod >/dev/null
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
unset EXPO_TOKEN
export CI=1 EXPO_NO_TELEMETRY=1
npx --no-install expo prebuild --platform ios --no-install
(cd ios && pod install)
scheme="${MOBILE_SCHEME:-RiceProduct}"
xcodebuild -workspace "ios/$scheme.xcworkspace" -scheme "$scheme" \
  -configuration Release -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' \
  -derivedDataPath "$root/.build/ios-sim" ARCHS=arm64 ONLY_ACTIVE_ARCH=NO \
  CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO build
