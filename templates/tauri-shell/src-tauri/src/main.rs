#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

#[cfg(not(any(target_os = "macos", target_os = "linux", target_os = "windows")))]
compile_error!("This shell supports only macOS, Linux and Windows desktop targets");

mod oidc_loopback;
mod product;
mod session_store;

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            session_store::session_store_get,
            session_store::session_store_set,
            session_store::session_store_clear,
            oidc_loopback::oidc_loopback_authorize,
        ])
        .run(tauri::generate_context!())
        .expect("failed to run the product desktop shell");
}
