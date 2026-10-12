# Changelog

All four packages (`@moabualruz/rice-ui-tokens`, `-core`, `-web`, `-native`) are versioned in lockstep and published
privately to the Nexus npm-hosted repository (`docs/publishing.md`).

## 0.1.0

The first publish. Pin exact versions; the 0.x line may change between minors.

- tokens: one token source (`design/tokens.css`) generating three themes in light and dark as CSS, StyleX constants and plain
  React Native values; status roles (success, info, warn, danger, neutral, stale, unknown, partial) with a glyph each; a
  WCAG 2.2 contrast gate over the pair list in the source, covering status text on the button faces; forced colors and reduced
  motion; bundled fonts (SIL OFL 1.1).
- core: `createProductClient` over openapi-fetch, `useLoad`, the fetch-based SSE `subscribe` and `useLive`; the status and
  freshness vocabulary (`classifyFreshness`, `formatRatio`, `aggregateStatus`, property tested); the configuration model for
  CFG-0 (`/config`: fields from a schema, layers, typed values, planned changes, secret references, wizard reducer, draft
  store, hooks, Standard Schema adapter) and the ajv 8.20.0 (`/ajv`) and @cfworker/json-schema 4.1.1 (`/cfworker`) engines.
- web: React Aria Components 1.22.1 on StyleX: ActionButton, Dialog, DataTable (TanStack Table), the form controls (TextField,
  TextArea, SearchField, Select, ComboBox, Checkbox, RadioGroup, Switch, Slider, Form), ConfigForm, Wizard and SecretField, the
  status components, charts (Gauge, Meter, LineChart, BarChart, Spark), icons and the component manifest
  (`@moabualruz/rice-ui-web/components.json`) with its platform availability.
- native: Button, Dialog, DataList (FlashList), LineChart (react-native-svg), the status components, the form controls (Select as
  a sheet, Slider on @react-native-community/slider 5.2.0), ConfigForm, Wizard and SecretField; `ThemeProvider` on the native
  token object. Compiled `dist`; React, React Native, FlashList, react-native-svg and the slider are peers pinned to the Expo SDK 57.

Not in 0.1.0: popover, menu, tooltip, toast, drawer, the navigation shell, the command palette, graph view, diff, log and
timeline viewers, and the data display states beyond DataTable and DataList (tickets 16 to 22).
