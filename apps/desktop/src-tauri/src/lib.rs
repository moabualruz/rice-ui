use tauri::Manager;

mod oidc_loopback;
mod session_store;

// RICE_UI_START_PATH (for example "probe.html?stub=http://127.0.0.1:8787") makes the main window navigate to
// that path of the bundled catalog build at start. The webview CORS and streaming probe uses it
// (scripts/probe.ts); unset, the shell opens the catalog as before.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            session_store::session_store_get,
            session_store::session_store_set,
            session_store::session_store_clear,
            oidc_loopback::oidc_loopback_authorize,
        ])
        .setup(|app| {
            if let Ok(path) = std::env::var("RICE_UI_START_PATH") {
                if let Some(window) = app.get_webview_window("main") {
                    let target = window.url()?.join(&path)?;
                    window.navigate(target)?;
                }
            }
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running the Rice UI desktop shell");
}
