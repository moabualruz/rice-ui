# rice-ui

Private shared React and React Native UI foundation for the Rice product family. See `AGENTS.md` for
the rules, `docs/ORIGIN.md` for where the code came from and `packages/*/` for the individual packages.

```
npm ci
npm run check
```

## Linux browser gate

The `engines` job in `.github/workflows/ci.yml` runs Firefox and WebKit keyboard specs and axe over
12 original stories on a self-hosted Linux runner, inside the official Playwright Noble image:

```yaml
runs-on: [self-hosted, linux, x64, generic]
container:
  image: mcr.microsoft.com/playwright:v1.64.0-noble@sha256:06a9939e57531807f8d5fd76ce44b53165ffb7d7501d87ab10e285c20b1e971f
  options: --init --shm-size=1g
```

Use this pattern for other Rice web packages whose runner host is not an officially supported
Playwright distribution. The image supplies browsers and Ubuntu libraries; `npm ci` still installs
the repository's test package. Keep the image version equal to `@playwright/test`, verify its digest
with Docker, and update both pins together. The job checks that equality before building. No host
package installation, browser download, privileged container, host networking or shared IPC is needed.
The container's private network makes port 6007 safe across parallel runner slots.

Run `npm ci` and `npm run build-storybook -w @moabualruz/rice-ui-web` inside that image, then from
`packages/web`:

```sh
PW_ENGINES=firefox CATALOG_PORT=6007 CI=1 npx playwright test --project=firefox
PW_ENGINES=webkit CATALOG_PORT=6007 CI=1 npx playwright test --project=webkit
```

The commands fail the job on any regression, with no blanket retries or `continue-on-error`.
For a manual Docker run, copy tracked source into a disposable workspace with its own `node_modules`
and remove the owned container afterwards. Never run `npm ci` against a mounted active checkout's
shared dependencies. This tests Linux Playwright WebKit, not Safari on a physical Apple device.
