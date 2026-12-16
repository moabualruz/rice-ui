# Tauri 2 rejects `cargo tauri build --manifest-path`; the CLI finds src-tauri from the desktop app directory, so this is the supported build of the desktop crate.
[working-directory('apps/desktop')]
desktop-build:
    npm exec -- tauri build --ci

api-standard-check:
    node scripts/api-standard.mjs

# Pre-publish Nexus verification: must be run on the publishing machine before any publish.
# Fails closed if RICE_UI_PUBLISH_REGISTRY (npm-hosted) or NPM_CONFIG_REGISTRY (npm-group) is missing.
release-nexus-check:
    npm run build
    node scripts/pack-check.mjs --nexus-dry-run
    node scripts/adoption.mjs
