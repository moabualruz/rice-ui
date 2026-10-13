# Published product adoption reference

This independent Vite plus Expo product installs all four Rice UI packages at published **0.5.0**.
It is not a workspace consumer, a package-release candidate test or a claim of 0.1.0 compatibility.
The product owns `shared/api.json`, generated `shared/paths.ts`, transport origin, vocabulary,
item state and SSE refresh. Rice UI supplies the client, web AppShell/DataTable and native
ScreenContainer/DataList. Both surfaces use the same product hook.

## Reproducible checks

From the repository root, `npm run check:adoption` validates exact published pins, the committed
portable npm v3 lock, approved private registry origin, integrity and template provenance.
The canonical pack gate runs `node scripts/adoption.mjs` in a fresh isolated output directory:

1. `npm ci --no-workspaces` from this committed lock, without changing it.
2. Reject package links, symlinks and dependencies escaping this independent installation.
3. Regenerate product API paths and require exact equality with committed output.
4. Type-check web and native separately, build Vite and export iOS/Android Hermes bundles.
5. Run Chromium against the real product HTTP/SSE stub: initial typed GET, SSE-triggered changed
   rows, full-page axe at three widths in three themes and two modes, reflow and skip-link focus.

The builds are not native launch, native screen-reader or Maestro evidence. A passing browser run
qualifies this rendered product reference only, not the entire component catalog.

## Template provenance

`mobile/template/` is the unchanged `expo-app` template from `rice-ui-v0.5.0`, with its generated
`rice-ui-template.lock` and per-file SHA256 values. `scripts/vendor-template.mjs --verify` checks it.
The product imports the vendored UIScene plugin but owns its package, Metro configuration, app
identifiers and entry screen outside the baseline. Upgrade by vendoring a new immutable baseline
and reviewing the diff, not by rewriting this lock to bless modified template bytes.

The registry lock retains private Rice package endpoints at Nexus npm-group and canonical public
URLs for public dependencies. `.npmrc` has no credentials. Keep auth in the existing user-level
configuration or environment. The checked-in lock is intentional; generated exports, dependencies
and `.expo/` state are ignored.

## Native acceptance and recorded iPhone run

The app identifier is `com.example.riceadoption`. On an authorized existing simulator/emulator,
set `EXPO_PUBLIC_PRODUCT_URL` to a loopback stub reachable from that device before producing its
native build. `node stub.mjs` defaults to port 4187; the automated browser check uses an ephemeral port.
For Android the host loopback may require an existing emulator host mapping or authorized port
forwarding. The default URL is not proof of device connectivity.

Install/launch through the owning Expo/native workflow, then run `mobile/smoke.yaml` with Maestro.
It asserts the heading, live connection and initial API row. Send a POST to
`/api/v1/fixture/change` on the same running stub, then run `mobile/updated.yaml` without relaunching;
it asserts the changed row after the real SSE refresh. Keep the stub running across both flows.
An authorized iPhone 17 / iOS 27.0 simulator run on 2026-10-13 built the independent Release app,
passed both Maestro flows against the real loopback stub, and retained the changed-row screenshot.
The product supplies safe-area insets to ScreenContainer; the original status-bar overlap and its
corrected screenshot are retained separately. Source, lock and binary digests and native exit statuses
are in [the scoped receipt](../../docs/prototype-evidence/platform-matrix/adoption-ios-evidence.json).
This is not Android, screen-reader or full native catalog qualification. No device tool is invoked
by the canonical gate. Future device runs require their own authorized window; do not infer permission
from this historical pass.
