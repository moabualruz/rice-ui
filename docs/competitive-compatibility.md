# Competitive compatibility

`packages/web/manifest/competitive.json` is the machine-readable carrier contract for the 27 competitive rows, `CB-01` through `CB-27`. It records which rice-ui component carries each row for the web and native package families, and it records an explicit no-UI decision where the owning product layer is not rice-ui.

## Platform mapping

| Package | Declared platforms | Meaning |
| --- | --- | --- |
| `@moabualruz/rice-ui-web` | `web`, `tauri` | The web component is the same carrier in a browser and in the Tauri webview. |
| `@moabualruz/rice-ui-native` | `native` | The React Native component is the native carrier. |

A carrier names an exported component entry in `packages/web/src/manifest/components.json`. A carrier is not a claim that a product already wires the behavior; it identifies the shared UI seam that a product adapter must use. Product behavior, data ownership and backend support remain with the owner named by the row.

## Validation

Run the contract check from the repository root:

```sh
npm run check:competitive
```

The validator uses `packages/web/manifest/competitive.schema.json` and then checks repository relationships that JSON Schema cannot express:

- every row is present exactly once and appears in canonical `CB-01` through `CB-27` order;
- every carrier resolves to an existing package and component entry;
- web carriers claim exactly `web` and `tauri`, while native carriers claim exactly `native`;
- a row marked `carriers` has at least one carrier and no reason;
- a row marked `none` has no carriers and a reason of sufficient detail;
- a row cannot list the same package and component twice.

The check is part of `npm run gate -- --phase ci` and the negative test deliberately names a missing carrier so an incomplete manifest cannot pass through CI.

## No-UI rows

`CB-07` and `CB-08` intentionally have no rice-ui carrier. `CB-07` belongs to the platform AI backbone, which owns model capability and support profiles. `CB-08` belongs to memory application owners, which own version-bound adapters and recovery. These reasons are part of the contract, not omissions waiting for a placeholder component.

## Runtime compatibility

The published adoption baseline remains private `0.5.0`. The following compatibility set is bound to
the committed package lock and maintained templates; a broader package peer or engine range is not
qualification of another runtime. The planned `1.0.0` release must retain this set or qualify a
deliberate change before publication.

| Runtime or tool | Compatibility set |
| --- | --- |
| React and react-dom | 19.2.3, one resolved copy of each |
| React Native | 0.86.3, paired with the Expo SDK compatibility data |
| Expo | SDK 57.0.x; the recorded template and device baseline is 57.0.27 |
| Storybook | 10.6.x; the committed catalog lock resolves 10.6.1 |
| Node and package manager | Node 24 and npm for repository and template gates |
| Web presentation | React Aria Components 1.22.1 and StyleX 0.19.1 |
| Desktop template | Tauri 2.12.3, locked Rust dependencies, system webview |
| Browser automation | Playwright 1.64.0 and its matching browser builds |

The browser targets are Chromium, Firefox and Linux WebKit. Their full catalog and keyboard checks
are mandatory hosted jobs, and a failed or cancelled run does not qualify its revision. Linux WebKit
does not establish physical Safari support. Desktop targets use actual macOS WKWebView, Linux
WebKitGTK and Windows WebView2; browser-engine checks do not substitute for embedded-webview proof.

[The accessibility qualification statement](accessibility-qualification.md) and
[the generated component matrix](accessibility-matrix.json) identify the recorded runtime scopes.
Native macOS arm64 and Linux arm64 have scoped component-story webview evidence; macOS amd64 has
translated Rosetta launch evidence, not native Intel qualification. Windows amd64 has historical
evaluation-VM evidence, not a current full-catalog claim. Windows arm64 has no delivered qualification
and is outside the supported release claim until its owning release task supplies evidence.

iPhone and Android simulator/emulator records cover their named components, artifacts and scenarios.
iPad portrait and landscape assertions do not establish true split-view layouts. Complete current
native-catalog, spoken iOS VoiceOver and full human family qualification remain open. The Android
x86_64 pool capability is pending its owning infrastructure task; missing setup alone is not an
unsupported-platform conclusion. Unsupported per-component fallbacks and reasons are recorded in
`components.json`; a supported component with missing runtime proof remains unqualified rather than
being silently removed from the matrix.

## Release and support policy

Production consumers adopt stable private releases only, pin all four used Rice UI packages to the
same exact version, and commit their dependency and template locks. Release candidates and mutable
checkout aliases are qualification inputs, not supported production releases. Published package
versions and release assets remain immutable.

Patch fixes move forward. A defective stable version is replaced by a patch release with migration
and re-pin guidance; deleting or silently replacing its bytes is not recovery. From `1.0.0`, breaking
public API, token or behavioral changes require a major version. Before `1.0.0`, a minor version may
break. No long-term maintenance promise is made for superseded releases.

React, react-dom and React Native pins move only with a deliberate Expo SDK bump. The bump must pass
`check:pins`, package and consumer gates, the iOS scene-lifecycle probe, and the required native
device smoke checks described in [AGENTS.md](../AGENTS.md#pinned-react-and-react-native). A dependency's
latest version or wider peer range does not authorize moving the compatibility set.

To migrate from `0.x`, inventory the product's component imports, tokens, generated API bindings and
platform adapters against the selected release, replace all used Rice UI pins together, regenerate
the committed lock, and verify the vendored template before adapting it. Re-run the assembled
product's web accessibility and keyboard pipeline with its negative control, plus native flows for
the claimed targets. Preserve the previous digest-locked release for re-pin recovery. The detailed
registry/offline, theme, auth/SSE, Go embed and upgrade procedure is in [ADOPTION.md](ADOPTION.md).
This procedure does not claim that an unpublished `1.0.0` is available or compatible without testing.
