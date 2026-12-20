#!/usr/bin/env bash
# pre-push-fast.sh: quick checks on what this branch changes since origin/main, for the pre-push hook.
# The merge gate is the required GitHub check, which runs these and everything else on the whole tree. A missing
# optional tool or a spent time budget is reported and left to that check; a finding always stops the push.
#   PRE_PUSH_SECONDS  time budget for each type check and each test run (default 30)
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
say() { printf 'pre-push: %s\n' "$*"; }
base="$(git merge-base HEAD origin/main)" || { say 'no merge base with origin/main; run git fetch origin' >&2; exit 1; }

changed=()
while IFS= read -r -d '' path; do changed+=("$path"); done < <(git diff --name-only -z --no-renames --diff-filter=ACMR "$base" HEAD)
[ "${#changed[@]}" -gt 0 ] || { say 'nothing changed since origin/main'; exit 0; }

budgeted() { # LABEL COMMAND...: a spent budget passes unless the output already shows a failure
  local label="$1" log status=0
  shift
  if ! command -v timeout >/dev/null 2>&1; then say "$label: no timeout command, left to CI"; return 0; fi
  log="$(mktemp)"
  timeout "${PRE_PUSH_SECONDS:-30}" "$@" >"$log" 2>&1 || status=$?
  if [ "$status" -eq 124 ] && ! grep -Eq 'FAIL|error TS[0-9]+' "$log"; then
    say "$label: ${PRE_PUSH_SECONDS:-30}s budget spent, the rest is left to CI"
  elif [ "$status" -ne 0 ]; then
    cat "$log" >&2
    rm -f "$log"
    say "$label: failed" >&2
    return 1
  else
    say "$label: ok"
  fi
  rm -f "$log"
}

bash scripts/check-no-dashes.sh "$base..HEAD"
if command -v gitleaks >/dev/null 2>&1; then
  gitleaks git --no-banner --redact --log-opts="$base..HEAD"
else
  say 'gitleaks is not installed, the secret scan is left to CI'
fi
node_modules/.bin/biome check --no-errors-on-unmatched --files-ignore-unknown=true "${changed[@]}"
for check in check-pins check-toolchain check-boundaries check-conventions; do node "scripts/$check.mjs"; done
node scripts/portable-lock.mjs --check package-lock.json

script_tests=()
for path in "${changed[@]}"; do
  case "$path" in
    scripts/*.test.mjs) script_tests+=("$path") ;;
    scripts/*.mjs) [ ! -f "${path%.mjs}.test.mjs" ] || script_tests+=("${path%.mjs}.test.mjs") ;;
    *.sh | .githooks/*) bash -n "$path" ;;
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
    *'vitest run'*) (cd "$workspace" && budgeted "$workspace related tests" npm exec -- vitest related --run --passWithNoTests "${sources[@]}") ;;
  esac
  case "$scripts" in
    *jest*) (cd "$workspace" && budgeted "$workspace related tests" npm exec -- jest --passWithNoTests --findRelatedTests "${sources[@]}") ;;
  esac
done
say 'fast checks passed; the required GitHub check is the merge gate'
