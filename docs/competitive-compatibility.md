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
