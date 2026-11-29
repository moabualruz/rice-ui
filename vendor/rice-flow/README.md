# Vendored rice-flow model

`@moabualruz/rice-flow-model` is private and unpublished on the public registry, and no registry address may enter this
repository's lock (`npm run check:private-endpoints`), so the workspace installs it from a verified tarball, the
pattern `docs/ADOPTION.md` uses for private Rice packages. The lock records the tarball's npm integrity, so `npm ci`
refuses a changed file; `SHA256SUMS` beside it is checked with `shasum -a 256 -c SHA256SUMS`.

| Version | Source | Made with |
| --- | --- | --- |
| 0.2.0 | rice-flow `main` at `8e52540` (pull request 1 merged) | `node scripts/publish.mjs pack model <dir>` after `npm run build` |

`@moabualruz/rice-ui-editors` declares the model as an exact peer dependency, so a product installs the same version
from the private npm registry or from this tarball. To move to a new model version: pack it in rice-flow, add a new
version directory with its `SHA256SUMS`, point the root `devDependencies` entry and the editors peer at it, run
`npm install`, and delete the old directory.

## Product install from the private registry

rice-flow publishes the model (and the two engines) to the private npm-hosted registry through its guarded wrapper
(`RICE_FLOW_PUBLISH=1 RICE_FLOW_PUBLISH_REGISTRY=<npm-hosted> node scripts/publish.mjs publish model`). A product that
adopts the editors installs the exact peer from its environment's npm-group registry, the same way it installs the
rice-ui packages; no registry address goes into a tracked file:

```sh
npm install --save-exact @moabualruz/rice-ui-editors@<rice-ui version> @moabualruz/rice-flow-model@0.2.0
```

Proof of 2026-11-29: a fresh consumer outside this repository installed `@moabualruz/rice-flow-model@0.2.0` from the
npm-group registry; its lock integrity (`sha512-Wb0gcwBN...UWzTFScJQ==`) equals the integrity of the vendored tarball
recorded in this repository's `package-lock.json`, and `validateAuthoringArtifact` loads and runs from it. The
published bytes and the workspace bytes are therefore the same package.
