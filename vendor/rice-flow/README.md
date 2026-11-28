# Vendored rice-flow model

`@moabualruz/rice-flow-model` is private and unpublished on the public registry, and no registry address may enter this
repository's lock (`npm run check:private-endpoints`), so the workspace installs it from a verified tarball, the
pattern `docs/ADOPTION.md` uses for private Rice packages. The lock records the tarball's npm integrity, so `npm ci`
refuses a changed file; `SHA256SUMS` beside it is checked with `shasum -a 256 -c SHA256SUMS`.

| Version | Source | Made with |
| --- | --- | --- |
| 0.2.0 | rice-flow branch `feat/authoring-artifact` at `aa99dc0` (pull request 1) | `node scripts/publish.mjs pack model <dir>` after `npm run build` |

`@moabualruz/rice-ui-editors` declares the model as an exact peer dependency, so a product installs the same version
from the private npm registry or from this tarball. To move to a new model version: pack it in rice-flow, add a new
version directory with its `SHA256SUMS`, point the root `devDependencies` entry and the editors peer at it, run
`npm install`, and delete the old directory.
