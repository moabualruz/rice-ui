#!/usr/bin/env bash
# check-no-dashes.sh: reject em/en dashes in ADDED lines.
#
# Ported from abualruz-homelab scripts/check-no-dashes.sh. Scans additions only,
# so history that predates the rule
# never blocks an unrelated change; stays fast on any repo size. Fail closed: a
# git failure blocks the commit or the build too.
#
# The glyphs are built from byte escapes (em = e2 80 94, en = e2 80 93) so this
# file never contains the literal characters, which would otherwise make the
# gate trip over its own source.
#
# Usage:
#   check-no-dashes.sh              # staged additions (pre-commit hook)
#   check-no-dashes.sh <range>      # additions in a range (CI, e.g. base...HEAD)
set -uo pipefail

EM="$(printf '\342\200\224')"
EN="$(printf '\342\200\223')"

RANGE="${1:-}"

# -U0: pure added lines, no context. --diff-filter=ACMR skips deletions.
if [ -n "$RANGE" ]; then
  OUT="$(git diff -U0 --no-color --diff-filter=ACMR "$RANGE" 2>&1)" || {
    echo "no-dashes: git diff ${RANGE} failed; failing closed" >&2
    printf '%s\n' "$OUT" >&2
    exit 1
  }
else
  OUT="$(git diff --cached -U0 --no-color --diff-filter=ACMR 2>&1)" || {
    echo "no-dashes: git diff --cached failed; failing closed" >&2
    printf '%s\n' "$OUT" >&2
    exit 1
  }
fi

printf '%s\n' "$OUT" | LC_ALL=C awk -v em="$EM" -v en="$EN" '
  BEGIN { bad = 0; file = "?" }
  # A "+++ " line is only a FILE HEADER before the first hunk of that file.
  # Inside a hunk it is CONTENT: an added line whose text starts with "++ "
  # renders as "+++ ..." in the diff. Treating that as a header skipped the
  # line entirely, so a dash on it was never checked. Reproduced against this
  # gate before the fix: a staged line reading "++ ... em dash ..." reported
  # "additions clean", exit 0. The docs in this repo embed diff snippets, so it
  # is a live bypass, not a curiosity. "diff --git" resets the flag because it
  # is the one marker that reliably starts the headers of a new file.
  /^diff --git / { in_hunk = 0 }
  /^\+\+\+ / && !in_hunk { file = substr($0, 5); sub(/^b\//, "", file); next }
  /^@@/ {
    in_hunk = 1
    hunk = $0
    sub(/^@@ -[0-9]+(,[0-9]+)? \+/, "", hunk)
    sub(/[ ,].*$/, "", hunk)
    lineno = hunk + 0
    next
  }
  /^\+/ {
    if (index($0, em) > 0 || index($0, en) > 0) {
      bad += 1
      line = substr($0, 2)
      gsub(em, "<EM-DASH>", line)
      gsub(en, "<EN-DASH>", line)
      printf "no-dashes: %s:%d: %s\n", file, lineno, line
    }
    lineno += 1
    next
  }
  END {
    if (bad > 0) {
      printf "no-dashes: %d added line(s) contain em/en dashes; use - , ; : or parentheses\n", bad
      exit 1
    }
  }
'
rc=$?
if [ "$rc" -ne 0 ]; then
  exit 1
fi
echo "no-dashes: additions clean${RANGE:+ (${RANGE})}"
