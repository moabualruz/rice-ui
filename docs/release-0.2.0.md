# rice-ui 0.2.0 release record

Operator step run from this MacBook on 2026-10-13. Contents: overlays (ticket 16), data display (18), the navigation shell (17) and charts (20); see `CHANGELOG.md`.

- Tag: `rice-ui-v0.2.0` on `b0fec3a6d07ef4afe900737e7be6635fbbac78f5` (main). CI for that commit: run 38332460701, conclusion success. The run sat queued for about 47 minutes behind the pool admission guard on mkh-pc (`guard=deferred mode=enforce`), then ran; `catalog (2)` failed once with `page.goto: net::ERR_NETWORK_CHANGED` (a host network change, not a product assertion) and passed on a rerun of that one job; no green job was rerun. Before the push the full catalog gate (152 specs, 6 chunks per all-stories spec) was also run locally: 150 passed, 2 skipped, exit 0.
- Registry: `http://100.77.52.131:8081/repository/npm-hosted/` (the hosted repository, never the group), identity `rice-publisher` from OpenBao `kv/homelab/rice/release/nexus` (keys `username` and `rice-publisher-password`), read inside the publishing process through `scripts/bao-operator-run.sh` (the helper logs in as the normal operator and revokes its token on exit), written to a mode 0600 `.npmrc` in a mode 0700 directory that is removed on exit. No credential was printed, committed or newly created; no new token, key or identity was generated.
- Order and exit codes: tokens 0, core 0, web 0, native 0, with `RICE_UI_PUBLISH=1`, tag `latest`, no provenance flag, no attestation, no Actions artifact. Tools: node v24.18.0, npm 12.0.2, publint 0.3.25, attw 0.18.5, gh 2.102.0.

| Package 0.2.0 | Bytes | SHA-256 of the tarball | npm integrity |
| --- | --- | --- | --- |
| @moabualruz/rice-ui-tokens | 110122 | `aff77e23ac607448dcc2fa0ce6ffb211795b6324074e20dc3357d8a7528ddadf` | `sha512-UmC+fvrCLLvXSkZ8ERGAm7QULdAo9dTQ65ps6V9Z7qfEHX6orPb1yM7U0gnfYbqEdgO3VkGViYUPvuCQn5Fiew==` |
| @moabualruz/rice-ui-core | 62521 | `33f2619225b7422cd637e3ec53d839c5f0b27e4f739c09cff382dee6ed282c70` | `sha512-m79q1w2BvFgWmoasT3jQtKBR+eAfxpIA91dnQpKuERSw5ek4KZDP3ZK5XHVbRnEwjUMC2cyA+60F9vHXrW8GMQ==` |
| @moabualruz/rice-ui-web | 95402 | `ca826af0a3156b5d186c229221af190503126d555ec044610d0fa2a56f08495d` | `sha512-OWmeZleI4i8r+9sbaLss3mBTdVAQsuJqDc0JkB85fPjJLnIrAvpA6+r5TptgtVjV2+nncbBtXane6TtDjYe6bw==` |
| @moabualruz/rice-ui-native | 49244 | `bc66d46c0a13081ec616fbba680d8f9eff796e076a83e92df6b6d87813771117` | `sha512-XgWKZMMVpSdqhcsQerttZ00IcBJTBMOK6LbtItxzZp1yJ7bc54b4XCguk4GGVMUrWjM9i59sX6cRGnvf1cXYqA==` |

The same tarballs, the four CycloneDX SBOMs and `SHA256SUMS.txt` are attached to the private GitHub Release `rice-ui-v0.2.0` on `moabualruz/rice-ui`.

## Verification

- `npm view @moabualruz/rice-ui-{tokens,core,web,native}@0.2.0 dist.integrity` through `http://100.77.52.131:8081/repository/npm-group/` equals the pack report for all four.
- `node scripts/fixtures.mjs --registry http://100.77.52.131:8081/repository/npm-group/` installs the Node, web and Expo consumers from the registry: Node fixture passes, web fixture type-checks, builds and has 0 axe violations in 6 renders, Expo fixture bundles iOS and Android Hermes (2,366,373 and 2,371,768 bytes). The first attempt failed with ETARGET because npm served a cached packument that listed only 0.1.0; it passed with `npm_config_prefer_online=true`.

## Notes

- The write policy is still `ALLOW_ONCE`: 0.2.0 cannot be redeployed; rollback is fixing forward (0.2.1).
- Optional signature over the digest list (release spec R-5): deferred, as in 0.1.0; it needs an existing signing key reference and none was used.
- The manifest records the `@moabualruz/rice-ui-core` base library version in each component file; from 0.3.0 `scripts/set-version.mjs` moves those too (the 24 files that name it were edited by hand for 0.2.0), and `--check` reports a stale one.
