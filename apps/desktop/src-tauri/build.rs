fn main() {
    tauri_build::try_build(tauri_build::Attributes::new().app_manifest(
        tauri_build::AppManifest::new().commands(&[
            "session_store_get",
            "session_store_set",
            "session_store_clear",
        ]),
    ))
    .expect("failed to build desktop permissions")
}
