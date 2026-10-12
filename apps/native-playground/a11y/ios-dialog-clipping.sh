#!/usr/bin/env bash
# ios-dialog-clipping.sh TREE.tsv: pass when every dialog action (Cancel, Delete) lies inside the dialog card, using
# the frames in a `maestro hierarchy` dump written by ios-voiceover.sh textsize (lines "[x0,y0][x1,y1]<TAB>label").
# The card is the widest frame named after the dialog title. Exit 0 when no action is clipped, 1 otherwise, 2 on a
# dump that does not contain the dialog. Ticket rice-ui-v1/01 defect: Cancel was cut off at the left screen edge at the
# largest accessibility text size; flexWrap on the action row fixed it.
set -euo pipefail
tree="${1:?usage: ios-dialog-clipping.sh TREE.tsv}"
title="${DIALOG_TITLE:-Delete the item}"
awk -F'\t' -v title="$title" '
  function frame(s, a) { gsub(/[][]/, " ", s); gsub(/,/, " ", s); split(s, a, " "); fx0 = a[1]; fy0 = a[2]; fx1 = a[3]; fy1 = a[4] }
  $2 == title { frame($1); w = fx1 - fx0; if (w > cw) { cx0 = fx0; cx1 = fx1; cw = w } }
  $2 == "Cancel" || $2 == "Delete" { frame($1); n++; ax0[n] = fx0; ax1[n] = fx1; name[n] = $2 }
  END {
    if (cw == 0 || n == 0) { print "no dialog card or no actions in the dump"; exit 2 }
    bad = 0
    for (i = 1; i <= n; i++) {
      ok = (ax0[i] >= cx0 && ax1[i] <= cx1)
      printf "%s: x %d..%d inside card %d..%d: %s\n", name[i], ax0[i], ax1[i], cx0, cx1, (ok ? "yes" : "NO, clipped")
      if (!ok) bad = 1
    }
    exit bad
  }' "$tree"
