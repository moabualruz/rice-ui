# Tauri 2 rejects `cargo tauri build --manifest-path`; the CLI finds src-tauri from the desktop app directory, so this is the supported build of the desktop crate.
[working-directory('apps/desktop')]
desktop-build:
    npm exec -- tauri build --ci

api-standard-check:
    node scripts/api-standard.mjs
