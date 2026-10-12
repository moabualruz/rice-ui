# rice-ui 0.1.0 release record

Ticket rice-ui-v1/12. Operator step run from this MacBook on 2026-10-12.

- Tag: `rice-ui-v0.1.0` on `f49173495ef32080ff0886f06eab661543a77b06` (main). CI for that commit: run 38290792406, conclusion success (13
  jobs; slowest catalog shard 752 s, so the 15 minute budget held with eight shards).
- Registry: `http://100.77.52.131:8081/repository/npm-hosted/` (the hosted repository, never the group), identity `rice-publisher`
  from OpenBao `kv/homelab/rice/release/nexus` (keys `username` and `rice-publisher-password`), read inside the publishing process through
  `scripts/bao-operator-run.sh`, written to a mode 0600 `.npmrc` in a mode 0700 directory, removed afterwards; no credential was printed or committed.
- Order and exit codes: tokens 0, core 0, web 0, native 0, with `RICE_UI_PUBLISH=1`, tag `latest`, no provenance flag, no attestation, no Actions artifact.
- Tools: node v24.18.0, npm 12.0.2, publint 0.3.25, attw 0.18.5 (the pack job), gh 2.102.0.

| Package 0.1.0 | Bytes | SHA-256 of the tarball | npm integrity |
| --- | --- | --- | --- |
| @moabualruz/rice-ui-tokens | 110123 | `630f365abd80d89924e95a7c0f1cccb2c76c6b39ad3f4a471beb75b56336992e` | `sha512-GXWOzF8Jigxdm9SWGppo3K8jCLmYm92AEfUQqk4vRmxLQRQySuL73Oub+UOc82OUhgnr/YuAKTpf7+kU6M7N/Q==` |
| @moabualruz/rice-ui-core | 40711 | `6b743289ed6822163cabffb94274ebefd7b7dae27e203be30e89473321834507` | `sha512-HKaOlOENIwS7YilBjAa+Kasx6jfNLNaafaDEJh4kAnvTAzxWswDy3FYeIb72ybZNoY5YrrHzFcrFwy2PkwMqfQ==` |
| @moabualruz/rice-ui-web | 53070 | `2f74ca11d060fcbba5efd6c2c583ed8fc6e3ab7d922c20457f2c81310691d96c` | `sha512-OVGpDASo/Z9RpxSWAHJlTEoA/n3XNFp3hWJSuNl6k0vUgRmDEC5dEBzsnB9n5746AYOXJb8H5mU9r5yMu6IYuA==` |
| @moabualruz/rice-ui-native | 27995 | `c731bc717e6330c356fa532bde382743c7088c3a404cccbaa5dbb2b76d5f428e` | `sha512-36WexHcJ34e5pGs2s5dY0+SKh9LoHktzbk/hc5mtPkZ3pq1nbDPYio5vOeER4USQ09Bw0v+Bq/V4cxvzAA2pRw==` |

The same tarballs, the four CycloneDX SBOMs and `SHA256SUMS.txt` are attached to the private GitHub Release `rice-ui-v0.1.0` on
`moabualruz/rice-ui` (visibility PRIVATE; an unauthenticated fetch of an asset returns 404).

## Verification

- `npm view @moabualruz/rice-ui-{tokens,core,web,native}@0.1.0` through `http://100.77.52.131:8081/repository/npm-group/` returns version 0.1.0 and an
  integrity equal to the pack report for all four.
- `node scripts/fixtures.mjs --registry http://100.77.52.131:8081/repository/npm-group/` (new option) installs the web, Expo and Node
  consumers from the registry, not from tarballs: each lockfile resolves every `@moabualruz` package from the registry with the pack report's
  integrity. Results: Node fixture passes (client, SSE subscriber, `tsc` under node16); web fixture type-checks, builds and has 0 axe violations
  in 6 renders; Expo fixture bundles iOS and Android Hermes (2,248,091 and 2,253,390 bytes).

## Preconditions and what could not be established

- Write policy (read on 2026-10-12 with the Nexus admin identity from the homelab SOPS vault, REST `GET /service/rest/v1/repositories/npm/hosted/npm-hosted`):
  before `storage.writePolicy = ALLOW`; after the owner-decided change (`PUT` of the same settings with only that field changed, HTTP 204) `ALLOW_ONCE`,
  read back as `ALLOW_ONCE`. Published versions are therefore immutable: a component cannot be redeployed. Rollback is fixing forward (0.1.1).
- Whether the publish role can delete is inconclusive: a DELETE of a component id that does not exist returned 404. Rollback is by fixing forward either way.
- Anonymous read of `npm-hosted` and `npm-group` inside the private NetBird mesh (an anonymous request for the `@moabualruz/rice-ui-core` packument
  returns 200) is accepted by the orchestrator under Q42 (private-by-default network exposure): the mesh is the access boundary, and these are
  build-time libraries. "restricted" in `publishConfig.access` is npm's flag and does not make Nexus require a login to read.
- Optional signature over the digest list (release spec R-5): deferred. `gen-release-keys.sh --product ui --only archive` writes into the rice-release
  repository (`keys/ui/minisign.pub`) and the homelab SOPS mirror, outside this repository; the operator runs it and `sign-release.sh` over
  `SHA256SUMS.txt` when a signed digest list is wanted. Not required by this ticket's gate.
