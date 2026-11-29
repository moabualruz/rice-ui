#!/usr/bin/env bash
# Print the drift between this repository's token source and Rice Observe's design owner copy.
#
#   scripts/diff-observe-tokens.sh <observe-checkout> [--strict]
#
# Until Observe adopts the rice-ui packages (rice-observe-family-v1 issue 12), Observe's
# docs/design/od/unified/tokens.css is still the design owner and edits are copied by hand into the DTCG source
# (packages/tokens/design/rice.resolver.json and its token files); afterwards that source is the only one and
# Observe's copy is removed. The rice-ui side is the generated packages/tokens/src/themes.css, which carries the
# same selectors. Numbers are compared without trailing zeros (the DTCG files store 0.170 as 0.17). This is
# read-only and manual: it never edits either file. It compares custom property declarations per rule (selector, name,
# value) and prints three lists: roles only in rice-ui (additive roles such as stale or focus-ring), roles
# only in Observe (should be empty), and roles whose value differs. Exit 0 always, unless --strict is given:
# then it exits 1 when a role is only in Observe or a shared role's value differs.
set -euo pipefail

usage() {
  echo "usage: $0 <observe-checkout> [--strict]" >&2
  exit 2
}

[ $# -ge 1 ] || usage
observe="$1"
strict=0
[ "${2:-}" = "--strict" ] && strict=1
here="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/packages/tokens/src/themes.css"
theirs="$observe/docs/design/od/unified/tokens.css"
[ -f "$here" ] || { echo "missing $here" >&2; exit 2; }
[ -f "$theirs" ] || { echo "missing $theirs (is $observe a Rice Observe checkout?)" >&2; exit 2; }

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# Flatten a stylesheet to "selector|--name<TAB>value" lines, comments dropped, only above the SHELL marker
# (the shell part is not tokens). The media queries after it are rice-ui only.
flatten() {
  # POSIX tools only (this runs on macOS and Linux): cut at the SHELL marker, join lines, drop comments, one
  # rule per line, then emit one line per custom property declaration. The generated themes.css opens the ro-base
  # layer before its first rule; that line is dropped so the first selector reads as in Observe.
  sed -E -e '/^\/\* =+ SHELL/,$d' -e '/^@layer ro-base \{$/d' "$1" |
    tr '\n' ' ' |
    sed -E -e 's#/\*[^*]*\*+([^/*][^*]*\*+)*/##g' -e 's#\}#}\
#g' |
    sed -E -e 's/([0-9]+\.[0-9]*[1-9])0+([^0-9])/\1\2/g' -e 's/([0-9]+)\.0+([^0-9])/\1\2/g' |
    awk '
      index($0, "{") {
        sel = $0; sub(/\{.*/, "", sel); gsub(/^[ \t]+|[ \t]+$/, "", sel)
        body = $0; sub(/^[^{]*\{/, "", body); sub(/\}.*$/, "", body)
        n = split(body, parts, ";")
        for (i = 1; i <= n; i++) {
          decl = parts[i]
          if (decl !~ /^[ \t]*--[a-z0-9-]+[ \t]*:/) continue
          name = decl; sub(/^[ \t]*/, "", name); sub(/[ \t]*:.*/, "", name)
          val = decl; sub(/^[^:]*:[ \t]*/, "", val); gsub(/[ \t]+$/, "", val)
          printf "%s|%s\t%s\n", sel, name, val
        }
      }' | LC_ALL=C sort -t "$(printf '\t')" -k1,1
}

flatten "$here" >"$tmp/here.tsv"
flatten "$theirs" >"$tmp/theirs.tsv"
tab="$(printf '\t')"

LC_ALL=C join -t "$tab" -a1 -a2 -e MISSING -o 0,1.2,2.2 "$tmp/here.tsv" "$tmp/theirs.tsv" >"$tmp/joined.tsv"

only_here="$(awk -F'\t' '$3 == "MISSING" { print $1 }' "$tmp/joined.tsv")"
only_theirs="$(awk -F'\t' '$2 == "MISSING" { print $1 }' "$tmp/joined.tsv")"
differs="$(awk -F'\t' '$2 != "MISSING" && $3 != "MISSING" && $2 != $3 { printf "%s\n    rice-ui: %s\n    observe: %s\n", $1, $2, $3 }' "$tmp/joined.tsv")"

count() { if [ -z "$1" ]; then echo 0; else printf '%s\n' "$1" | grep -c .; fi; }

echo "tokens drift: packages/tokens/src/themes.css (rice-ui, generated) against $theirs (Observe)"
echo
echo "== only in rice-ui ($(count "$only_here") declarations; additive roles are expected) =="
printf '%s\n' "$only_here" | sed 's/^/  /' | sed '/^  $/d'
echo
echo "== only in Observe ($(count "$only_theirs") declarations; should be none) =="
printf '%s\n' "$only_theirs" | sed 's/^/  /' | sed '/^  $/d'
echo
echo "== value differs ($(printf '%s\n' "$differs" | grep -c '^[^ ]' || true) declarations) =="
printf '%s\n' "$differs" | sed '/^$/d' | sed 's/^\([^ ]\)/  \1/'

if [ "$strict" = 1 ] && { [ -n "$only_theirs" ] || [ -n "$differs" ]; }; then
  exit 1
fi
exit 0
