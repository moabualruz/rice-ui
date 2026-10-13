# rice-ui 0.3.0 release record

Published from this MacBook on 2026-10-13 through the existing operator/OpenBao path. Contents: structured api/v1 errors (ticket 27), Diff, LogViewer and Timeline (21), GraphCanvas, GraphOutline, ExplainTree and ImpactPreview (22), and ConfirmDialog acknowledgement reset (28). See `CHANGELOG.md`, `viewers.md`, `graph.md` and `overlays.md`.

## Source and delivery gate

- Frozen artifact source: `4eeb0b44c40872ab4a817e624c67e23238698b46`. The four tarballs and SBOMs were not rebuilt after freezing.
- Release tag: `rice-ui-v0.3.0` on `d15f221b858bbee1df0404343f020326f0db1963` (main). The changes after the frozen source are `.github/workflows/ci.yml`, `README.md` and a keyboard test oracle; shipped package inputs are unchanged.
- Exact-target self-hosted CI: [run 38362130273](https://github.com/moabualruz/rice-ui/actions/runs/38362130273), conclusion success, all ten jobs green. Chromium catalog shards: 179 passed, 2 skipped; the separate negative control failed on axe `button-name` as required. Coverage floors, typecheck, Biome, package lint, isolated tarball consumers, Linux desktop build and Linux desktop launch passed.
- Mandatory Firefox/WebKit gate: official Playwright `v1.64.0-noble@sha256:06a9939e57531807f8d5fd76ce44b53165ffb7d7501d87ab10e285c20b1e971f`, one engine at a time, 8 passed for each. `README.md` documents the reusable pinned-container pattern. This proves Linux WebKit, not physical Safari.
- Catalog shard 1 completed in 44m43s within its 45-minute native timeout. The negative-control job was queued until 08:11:17Z, then passed in 41 seconds. No successful job was rerun. The superseded run 38357322668 was canceled, not counted as passing evidence.

## Publication

Registry: `http://100.77.52.131:8081/repository/npm-hosted/`. Existing identity: `rice-publisher`, OpenBao `kv/homelab/rice/release/nexus`, keys `username` and `rice-publisher-password`. The operator used `abualruz-homelab/scripts/bao-operator-run.sh`; its temporary session was revoked on exit. The credential stayed in process memory/environment; the temporary npmrc contained an environment reference only and was removed by its cleanup trap. No new service identity or credential was created.

Publish order and native exit codes: tokens 0, core 0, web 0, native 0; `RICE_UI_PUBLISH=1`, tag `latest`, restricted access, no provenance flag, no attestation, no Actions artifact. Tools: Node 24.18.0, npm 12.0.2, publint 0.3.25, attw 0.18.5.

| Package 0.3.0 | Bytes | Tarball SHA-256 | npm integrity |
| --- | --- | --- | --- |
| @moabualruz/rice-ui-tokens | 111041 | `4742000928f0fb6a64695a579318ccec1ab5bb7a7cea21317fea618e77a75864` | `sha512-w4nosi+Gd4QVn4eUhURp9KB3RVl069ScRa80vZKwu9JpTjRrEI/7CGH96o/TTViS7ogm1Q6c8hjL7G9b/0usOA==` |
| @moabualruz/rice-ui-core | 83981 | `ccde3142dfbf193bdd5559c474753468371870ae6a749af2600fd876798fb7cc` | `sha512-fUu5PDCNe/LQY7a7is7yt0oquoQTAUNzIUAsz6DdiOgzyfWiwRVUZo8NSif6kS+qmBxr68MkSmD2rUaY/HEaww==` |
| @moabualruz/rice-ui-web | 121156 | `e8e07e8be416b73b95e9ba5289cee0eeccba4d4a7e01ff79ba07dc5ac90a278f` | `sha512-GKG/sRR7yozCIREyCxtsvhy+e9sCJeXIGh6m7zTAJlaTfWraP8VuqUnVCmNqOYAyPIWqtUelqLcjVIgu2ktONw==` |
| @moabualruz/rice-ui-native | 59413 | `c85a16d0232bbaa3db1201880fc3a6cc7dcc8437c4af720dfc9f1d83eafb43f0` | `sha512-vos8QzHsmVjgSrhxWK3336DO91cFwddYVBCNr+NRoVpWdFt+v6kz+ttRfcMXsCURMAe8s7ZddjKjgZSOCmgWcw==` |

All eight entries in `.pack/SHA256SUMS.txt` were verified before publication. The same tarballs, four CycloneDX 1.5 SBOMs and digest list are attached to the [private GitHub Release](https://github.com/moabualruz/rice-ui/releases/tag/rice-ui-v0.3.0). The provider-reported asset SHA-256 digests match the frozen files, and the tag resolves to the green target. Repository visibility remains PRIVATE.

## Registry consumer proof

`npm_config_prefer_online=true node scripts/fixtures.mjs --registry http://100.77.52.131:8081/repository/npm-group/` exited 0. `.pack/fixtures-registry-report.json` records three install exit codes 0, three check exit codes 0, no isolation failures and no report failures. Each lockfile resolves the Rice packages from npm-group with integrity equal to the frozen pack report; no workspace symlink is used.

- Node: client/subscriber and declaration resolution under `module: node16` pass.
- Web: declaration typecheck, Vite build, shipped CSS/fonts and 6 renders (3 themes x 2 modes) with axe-core 4.14.0, 0 violations.
- Expo 57: production Hermes bundles, iOS 2,500,494 bytes and Android 2,505,832 bytes, contain the installed packages' code.

## Acceptance interpretation and limits

- Ticket 27 uses the rice-contracts v1.2.0 golden fixtures (the ticket named v1.1.0). Structured failure is exposed as additive `useLoad.loadError`; the existing text `error` remains unchanged so 0.1.0 consumers are not broken.
- Ticket 28's reported button-dismissal defect was not reproduced at the public component seam. The distinct typed-acknowledgement retention after Cancel/Escape was reproduced and fixed. Pointer, controlled, async-parent, callback-count and stable-trigger focus regressions pass; no evidence claims the original report was reproduced.
- Viewer Maestro runs passed on iPhone and Android (40 steps each); graph runs passed on both (34 steps each). Their product records retain the actual device scope and earlier setup failures.
- The first local browser-container proof failed because a macOS archive included AppleDouble source files; the corrected archive excluded them and passed. This was setup failure, not product failure.
- Issue 23 remains partial: iPad split view, Linux arm64 and Android x86_64 qualification are not inferred from unrelated targets. This is not the 1.0.0 platform or screen-reader closeout.
- Nexus remains `ALLOW_ONCE`; consumers pin 0.3.0 exactly and roll forward for fixes. Optional signing of the digest list remains deferred, as in 0.1.0 and 0.2.0; no signing key was used.
