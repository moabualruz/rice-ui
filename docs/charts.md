# Charts, table alternatives and the Skia decision

Ticket rice-ui-v1/20. Web `LineChart`, `BarChart` (grouped, stacked, diverging), `Histogram` and `StackedRatioBar`, with the
existing `Gauge`, `Meter` and `Spark` kept; native `LineChart` (with `series`), `BarChart`, `Histogram` and `StackedRatioBar`.
The headless parts are in `@moabualruz/rice-ui-core/charts`: `checkSeries`, `summarize`, `chartTable`, `stackTotals`,
`histogram`, `downsample`, `bandsAt`, `checkBands`, `niceTop` and the English default words (`defaultChartLabels`).

## What every chart does

- A figure named by `label`, with a text `summary` (the product's takeaway, or a generated description of every series: first,
  last, lowest and highest value, the label of the highest, the unknown readings).
- A "View as table" toggle (`aria-pressed`, `aria-controls`) that swaps the drawing for a real table with a caption, headers and
  every row of the full data (the table shows the first 1000 rows and says how many more there are). On native the table is a
  list of rows that keeps the row and column names for the screen reader.
- Web: the plot is one tab stop; ArrowLeft and ArrowRight move between x steps, Home and End jump, each step is an image named
  with every series' value (`Tue: open 12, blocked 4`). The focusable step columns are as wide as the pitch between points; when
  a dense series makes them narrower than 24 px the table toggle is the "Equivalent" exception of WCAG 2.5.8 and the target-size
  gate checks that button instead (`data-target-equivalent="view-as-table"`).
- Native: the drawing is one element with `accessibilityRole="image"` and the summary as its label; the table is reachable by
  the toggle, which is an ordinary button.
- Color is never the only channel: each series has a marker shape (line) or a fill pattern (bars), the legend shows the same
  marker or pattern, and an unknown reading is a question mark and no bar, never zero. Stacked bars show the total and the
  unknown count; the stacked ratio bar names every part with its count and percent and keeps unknown inside the whole
  (denominator, doc 50; CB-22, CB-17).
- Threshold bands (`bands`) are product props with the product's names and tones; rice-ui has no level constants and no
  `LEVEL_TONE`. A band is drawn behind the plot with a dashed edge, named in the legend with its range, and refused when its
  range is reversed.
- An area closes down to zero inside each run of known readings and never across a gap.

## Counts in rows

`CountRows` (web and native, one contract) compares a few counts: one row per entry in the caller's order, with the label, the count
itself and a bar. The longest bar is the largest count, not the sum, so a bar is a comparison and never a share; no percent is
shown. Each row is one image named `label: count`. The `I18nProvider` locale writes the count; there is no format prop, so a count
cannot be replaced by a percent. A count that is negative,
fractional or not a number throws, so missing data is never shown as zero; use `StackedRatioBar` for the parts of one whole.

## One contract per chart

`LineChart`, `BarChart`, `Histogram` and `StackedRatioBar` each take one props type from `@moabualruz/rice-ui-core/contracts`
on web and native (`docs/STANDARD.md`); `ChartSeriesInput` is in `@moabualruz/rice-ui-core/charts`. `yTitle` and `xTitle` are
required on `LineChart` and `BarChart`, and `xTitle` on `Histogram`, on both platforms. `width` and `height` (and `width` on
`StackedRatioBar`) are native only layout props in points; web ignores them and sizes by its container.

- `BarChart` `mode="diverge"` works on native as on web: the first series above zero and the second below it, each side with its
  own nice top (the lower side with more headroom), the axis reading both sides as positive amounts, bands named in the legend
  but not drawn, and the same image element, summary and table as the other modes.
- The native `LineChart` input of ticket 11 (`accessibilityLabel`, `values`, optional positional `labels`) is deprecated and
  accepted by both renderers. `lineChartSeriesProps` normalizes it at the renderer boundary to the shared chart with one series
  named "Value" over the x title "Step" (`value` and `step` in `defaultChartLabels`), the label as its name and an empty
  summary, so the image element is still named by the
  takeaway alone; a missing x step name is its 1-based position. Native draws it bare: the image element alone, with no table
  toggle, legend or y title and 160 points high by default, so it stays one screen reader stop. Web draws the framed chart. Move to `label`, `labels`, `series`, `yTitle` and `xTitle`.
- A negative reading extends the `LineChart` value axis below zero by its own nice step (`lineScale` in
  `@moabualruz/rice-ui-core/charts`, shared by both renderers), so it is drawn inside the plot. The ticks are then bottom, zero
  and top, and an end tick within a tenth of the span of zero is dropped so its label does not overprint zero.

## Strict local CSP

For consumers serving exactly `Content-Security-Policy: default-src 'self'`, the qualified surface is the plain web
`Button`, `LineChart` (area and dashed series) and `BarChart` in `group`, `stack` and `diverge` modes, including their
keyboard and touch-operated table alternatives. Chart toggles use the plain `Button` (`ActionButton` is now its deprecated alias), not a React Aria pressable.
Serve the compiled `stylex.css`, token CSS, fonts and JavaScript as same-origin external assets; do not add
`unsafe-inline` or `unsafe-eval`. SVG series styling uses CSSOM properties; the packed Go embed consumer verifies the
actual browser behavior rather than assuming inline style markup is allowed.

`fixtures/embed/check.mjs` enforces the exact header in Chromium over three themes and two modes, verifies rendered
series and table values, runs axe in chart and table states, and activates every toggle with Enter, Space and touch.
A separate `?unsupported-pressable` route renders a `Menu` whose `Button` trigger becomes the internal React Aria
pressable, and must produce an inline `style-src-elem` violation
from React Aria's transient `#react-aria-pressable-style`. That negative control is expected, not a positive-surface pass.
The generated `embed-report.json` binds package versions, chart names, toggle count, policy and negative-control result.

This is a bounded subset, not a universal strict-CSP claim. Overlay triggers and other React Aria pressable controls are
not supported by this exact policy without separately qualified style integration. React Aria-based overlays, including
`Dialog`, popovers, menus and tooltips, are outside this qualification: triggers can use the same pressable style producer
and overlays can introduce transient positioning or animation styles. Histogram, ratio and other chart components are
also outside this explicit proof. Products adopting them must qualify their actual rendered states before claiming
compatibility; this work does not change the desktop template's default CSP.

## Large series: the owned downsampling step

`downsample(values, max)` is the largest triangle three buckets method (LTTB, Steinarsson 2013): the first and last points stay,
and from each bucket the point that makes the largest triangle with the kept point before it and the average of the next
bucket stays, so peaks and troughs survive. A run of unknown readings keeps a gap marker. Only the drawing is thinned; the
summary and the table read the full series. `maxPoints` counts the points of each
series on its own; the default is 500 on the web and 300 on native.

Measured cost (this MacBook, Chromium 1280x800, the `TenThousandPoints` story, medians of 7 runs; whole page load including the
Storybook shell, which is the same in every row; `packages/web/bench/chart-render.mjs`, results in
`docs/prototype-evidence/charts-skia/web-render-10000*.json`):

| Case | SVG nodes | Browser task time | Script | Long tasks at 4x CPU throttle (5 runs) |
| --- | --- | --- | --- | --- |
| 120 points (Dense story, baseline) | 275 | 175 ms | 90 ms | 545 ms |
| 10,000 points thinned to 400 | 834 | 245 ms | 109 ms | 827 ms |
| 10,000 points thinned to 2,000 | 4,034 | 752 ms | 354 ms | 251 ms |
| 10,000 points, every point drawn | 20,034 | 979 ms | 133 ms | 5,377 ms |

The thinning step itself costs 0.02 ms for 10,000 points to 400 (median, p95 0.08 ms) and 0.14 ms for 100,000 points, in Node
(`bench/downsample.mjs`). Thinning 10,000 points to 400 costs about 70 ms over the baseline page; drawing every point costs
about 800 ms, and 5.4 s of long tasks on a throttled CPU. Single page-load figures are noisy (the 2,000 row has a lower
throttled long-task total than the baseline); the node counts and the unthinned long-task total are the stable signal.

No chart library was added. ECharts 6.1.0 (Apache-2.0) was the only candidate. Decision per chart type: line, bar (grouped,
stacked, diverging), histogram and stacked ratio bar are drawn by the owned SVG at the sizes above, so ECharts is not needed
for any of them. A product that needs a chart type owned SVG cannot deliver (a heat map or a scatter of tens of thousands of
points) reopens this per chart type.

## Skia versus react-native-svg (conflict C-6): SVG stays

Method (`apps/native-playground/bench/skia-vs-svg.sh`, `ChartBenchScreen.tsx`, `.maestro/bench-*.yaml`): the playground built
as a release app with `EXPO_PUBLIC_RICE_SCREEN=skia`. For each platform and implementation, 3 fresh launches; one run redraws
a line chart of N points 240 times (the data shifts a phase each frame) and the screen prints its own frame intervals. From the
outside: Android `dumpsys gfxinfo` (UI thread frames: total, janky, 50th, 90th, 99th percentile) and `dumpsys meminfo` (total
PSS); iOS the process resident memory and accumulated CPU time (`ps`). iPhone 17 simulator and the Pixel 7 emulator
(AVD rice-ui-p05, arm64), release builds, same host. Raw runs and TSVs: `docs/prototype-evidence/charts-skia/`.

Versions: `@shopify/react-native-skia` 2.6.2, the version Expo SDK 57 pins, with `react-native-reanimated` 4.5.1 and
`react-native-worklets` 0.10.1 (also the SDK pins; Skia 2.6.2 imports reanimated at load, so a Skia chart brings both into the
app). Skia 2.14.0 (the version the ticket named) was not measured: Expo 57's bundled native module versions pin 2.6.2, 2.14.0
needs worklets 0.7 or newer and reanimated 4 or newer (met by the SDK pins), but it is not the SDK-tested version. The
measurements are for the SDK-bound release.

Means of 3 runs (JS frame interval is the screen's own; "native" is gfxinfo):

| Platform, points | Impl | JS frame median / p95 / max | Frames over 33 ms of 240 | Native p50 / p99 | Memory | CPU time (iOS) |
| --- | --- | --- | --- | --- | --- | --- |
| Android, 5,000 | svg | 16.7 / 19.3 / 24 ms | 0 | 19 / 23 ms | 127 MB | n/a |
| Android, 5,000 | skia | 16.7 / 21.5 / 56 ms | 1 | 14 / 21 ms | 153 MB | n/a |
| iOS, 5,000 | svg | 16.7 / 17.9 / 18 ms | 0 | n/a | 341 MB | 7.7 s |
| iOS, 5,000 | skia | 16.7 / 18.1 / 18 ms | 0 | n/a | 344 MB | 5.2 s |
| Android, 50,000 | svg | 43.9 / 65.6 / 114 ms | 240 | 43 / 100 ms | 148 MB | n/a |
| Android, 50,000 | skia | 22.9 / 152 / 200 ms | 118 | 16 / 96 ms | 125 MB | n/a |
| iOS, 50,000 | svg | 36.3 / 63.5 / 225 ms | 240 | n/a | 255 MB | 29.5 s |
| iOS, 50,000 | skia | 16.7 / 18.1 / 18 ms | 0 | n/a | 202 MB | 13.8 s |

Reading:

- At the ticket's size, 5,000 points, both hold the 60 Hz frame on both devices. Skia saves about 30 percent CPU time on iOS
  and about 5 ms of UI thread time on Android, and costs about 26 MB more memory on Android. That is not an advantage that
  matters for a dashboard chart.
- Skia pulls ahead only far beyond that: at 50,000 points react-native-svg misses every frame on both devices (36 to 44 ms),
  Skia holds 60 Hz on iOS, and on Android halves the median but has a worse tail (p95 152 ms against 66 ms), so it is not a
  clean win there either.
- rice-ui never draws 50,000 points: the downsampling step above caps the drawn points at 500 by default, and 10,000 raw
  points thin to 400 in 0.02 ms. With the cap, SVG draws a chart that holds the frame, and Skia's cost (a native library, two
  more native modules in the app, and a pin that must follow the Expo SDK) buys nothing.
- Decision: SVG stays for every native chart and the question is closed. Skia would be adopted only for a specific chart that
  must draw tens of thousands of raw points per frame (a heat map or a scatter), with its own ticket and the same method.
- Caveats: simulator and emulator numbers, one host, 3 runs per cell, Android first-frame outliers (one 93 ms max in a Skia 5,000
  run). The Maestro visibility wait for the result line timed out in the 50,000 point runs (the line sat below the fold and the
  wait ran its full 120 s); the script then read the line from the device log or the accessibility hierarchy, and the line is in
  each raw file. The playground keeps `@shopify/react-native-skia`, reanimated and worklets as dependencies only for this bench
  screen.

## Verification (2026-10-13, this MacBook)

- Core `charts.test.ts`; web `charts.test.tsx` (jsdom, axe) and `nice.test.tsx`; native `charts.test.tsx` (RNTL).
- Web real browser: `e2e/charts.spec.ts` (6 specs: keyboard stepping, table toggle, patterns, unknown, histogram and ratio bar,
  10,000 points) and the all-stories gate over the `charts-*` stories with `STORY_FILTER='^charts-'` (axe in 3 themes x 2 modes
  at 320, 768 and 1280 px, reflow, target size, forced colors, reduced motion). The gate found three defects, all fixed: the end
  steps of a line chart were half as wide as the others, a dense series has columns narrower than 24 px (now the documented
  Equivalent exception), and the area wedge across a gap found by looking at the iOS screenshot.
- Maestro `apps/native-playground/.maestro/charts.yaml` on the Android emulator and the iPhone 17 simulator (release builds, 38
  steps each, exit 0): summary, table toggle and back for the bar chart, histogram and line chart (with a band and an unknown
  reading), and the stacked ratio bar. Logs and screenshots in `docs/prototype-evidence/charts/`.
