#!/usr/bin/env bash
# pre-push-web.sh: the checks of this repository on what the branch changes since origin/main, for the pre-push hook.
# scripts/pre-push-fast.sh, the shared tool, runs before it: secrets, dashes and shell syntax of what is pushed.
# The merge gate is the required GitHub check, which runs these and everything else on the whole tree. A type check or
# test run that spends its time budget is reported as not finished and left to that check; a finding stops the push.
#   PRE_PUSH_SECONDS  time budget for each type check and each test run (default 30)
set -euo pipefail
root="$(git rev-parse --show-toplevel)"
cd "$root"
say() { printf 'pre-push: %s\n' "$*"; }
base="$(git merge-base HEAD origin/main)" || { say 'no merge base with origin/main; run git fetch origin' >&2; exit 1; }

# Through a file, so that a failing git stops the push instead of looking like an empty change.
list="$(mktemp)"
trap 'rm -f "$list"' EXIT
git diff --name-only -z --no-renames --diff-filter=ACMR "$base" HEAD >"$list"
changed=()
while IFS= read -r -d '' path; do changed+=("$path"); done <"$list"
[ "${#changed[@]}" -gt 0 ] || { say 'nothing changed since origin/main'; exit 0; }

budgeted() { # LABEL COMMAND...
  local label="$1"
  shift
  bash "$root/scripts/pre-push-fast.sh" --budget "${PRE_PUSH_SECONDS:-30}" "$label" -- "$@"
}

node_modules/.bin/biome check --no-errors-on-unmatched --files-ignore-unknown=true "${changed[@]}"
for check in check-pins check-toolchain check-boundaries check-conventions; do node "scripts/$check.mjs"; done
node scripts/portable-lock.mjs --check package-lock.json

script_tests=()
for path in "${changed[@]}"; do
  case "$path" in
    scripts/*.test.mjs) script_tests+=("$path") ;;
    scripts/*.mjs) [ ! -f "${path%.mjs}.test.mjs" ] || script_tests+=("${path%.mjs}.test.mjs") ;;
  esac
done
if [ "${#script_tests[@]}" -gt 0 ]; then budgeted 'script tests' node --test "${script_tests[@]}"; fi

# Types and tests read the built output of the packages below them.
builds=''
for path in "${changed[@]}"; do
  case "$path" in
    packages/editors/*.ts | packages/editors/*.tsx | apps/*.ts | apps/*.tsx) builds='tokens core web native'; break ;;
    packages/*.ts | packages/*.tsx) builds='tokens core' ;;
  esac
done
for package in $builds; do
  log="$(mktemp)"
  npm run --silent build -w "packages/$package" >"$log" 2>&1 || { cat "$log" >&2; say "build of $package failed" >&2; exit 1; }
  rm -f "$log"
done

for workspace in packages/* apps/*; do
  [ -f "$workspace/package.json" ] || continue
  sources=()
  for path in "${changed[@]}"; do
    case "$path" in "$workspace"/*.ts | "$workspace"/*.tsx | "$workspace"/*.mts) sources+=("${path#"$workspace"/}") ;; esac
  done
  [ "${#sources[@]}" -gt 0 ] || continue
  budgeted "$workspace types" npm --prefix "$workspace" run --silent typecheck --if-present
  scripts="$(node -p 'JSON.stringify(require(process.argv[1]).scripts ?? {})' "$PWD/$workspace/package.json")"
  case "$scripts" in
    *'vitest run'*) (cd "$workspace" && budgeted "$workspace related tests" "$root/node_modules/.bin/vitest" related --run --passWithNoTests "${sources[@]}") ;;
  esac
  case "$scripts" in
    *jest*) (cd "$workspace" && budgeted "$workspace related tests" "$root/node_modules/.bin/jest" --passWithNoTests --findRelatedTests "${sources[@]}") ;;
  esac
done
say 'web checks passed'
