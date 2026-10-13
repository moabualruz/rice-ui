#[cfg(not(target_os = "linux"))]
use keyring::{Entry, Error};

#[cfg(target_os = "linux")]
#[path = "linux_session_store.rs"]
mod linux;

#[cfg(target_os = "macos")]
#[path = "macos_session_store.rs"]
mod macos;

#[cfg(target_os = "macos")]
use macos::credential_operation as noninteractive;

#[cfg(all(not(target_os = "linux"), not(target_os = "macos")))]
fn noninteractive<T>(
    operation: impl FnOnce() -> Result<T, &'static str>,
) -> Result<T, &'static str> {
    operation()
}

fn account_valid(account: &str) -> bool {
    !account.is_empty()
        && account.len() <= 128
        && account
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || b"._-".contains(&byte))
}

#[cfg(not(target_os = "linux"))]
fn storage_error(error: Error) -> &'static str {
    #[cfg(target_os = "macos")]
    return macos::storage_error(error);
    #[cfg(not(target_os = "macos"))]
    match error {
        Error::NoStorageAccess(_) => "session-storage-locked",
        _ => "session-storage-unavailable",
    }
}

#[cfg(not(target_os = "linux"))]
fn read_result(result: keyring::Result<String>) -> Result<Option<String>, &'static str> {
    match result {
        Ok(value) => Ok(Some(value)),
        Err(Error::NoEntry) => Ok(None),
        Err(error) => Err(storage_error(error)),
    }
}

#[cfg(not(target_os = "linux"))]
fn clear_result(result: keyring::Result<()>) -> Result<(), &'static str> {
    match result {
        Ok(()) | Err(Error::NoEntry) => Ok(()),
        Err(error) => Err(storage_error(error)),
    }
}

#[cfg(not(target_os = "linux"))]
fn entry(service: &str, account: &str) -> Result<Entry, &'static str> {
    if !account_valid(account) {
        return Err("session-storage-account");
    }
    Entry::new(service, account).map_err(storage_error)
}

#[tauri::command]
pub async fn session_store_get(
    app: tauri::AppHandle,
    account: String,
) -> Result<Option<String>, &'static str> {
    if !account_valid(&account) {
        return Err("session-storage-account");
    }
    let service = app.config().identifier.clone();
    #[cfg(target_os = "linux")]
    return linux::run(&service, &account, linux::Operation::Get).await;
    #[cfg(not(target_os = "linux"))]
    {
        tauri::async_runtime::spawn_blocking(move || {
            noninteractive(|| read_result(entry(&service, &account)?.get_password()))
        })
        .await
        .map_err(|_| "session-storage-unavailable")?
    }
}

#[tauri::command]
pub async fn session_store_set(
    app: tauri::AppHandle,
    account: String,
    token: String,
) -> Result<(), &'static str> {
    if !account_valid(&account) {
        return Err("session-storage-account");
    }
    let service = app.config().identifier.clone();
    #[cfg(target_os = "linux")]
    return linux::run(&service, &account, linux::Operation::Set(&token))
        .await
        .map(|_| ());
    #[cfg(not(target_os = "linux"))]
    {
        tauri::async_runtime::spawn_blocking(move || {
            noninteractive(|| {
                entry(&service, &account)?
                    .set_password(&token)
                    .map_err(storage_error)
            })
        })
        .await
        .map_err(|_| "session-storage-unavailable")?
    }
}

#[tauri::command]
pub async fn session_store_clear(
    app: tauri::AppHandle,
    account: String,
) -> Result<(), &'static str> {
    if !account_valid(&account) {
        return Err("session-storage-account");
    }
    let service = app.config().identifier.clone();
    #[cfg(target_os = "linux")]
    return linux::run(&service, &account, linux::Operation::Clear)
        .await
        .map(|_| ());
    #[cfg(not(target_os = "linux"))]
    {
        tauri::async_runtime::spawn_blocking(move || {
            noninteractive(|| clear_result(entry(&service, &account)?.delete_credential()))
        })
        .await
        .map_err(|_| "session-storage-unavailable")?
    }
}

#[cfg(all(test, not(target_os = "linux")))]
mod tests {
    use super::*;

    #[test]
    fn accounts_are_bounded_and_no_entry_is_not_a_backend_failure() {
        assert!(account_valid("product.session-1"));
        for account in ["", " ", "a/b", "a\0b", &"x".repeat(129)] {
            assert!(!account_valid(account));
        }
        assert_eq!(read_result(Err(Error::NoEntry)), Ok(None));
        assert_eq!(clear_result(Err(Error::NoEntry)), Ok(()));
        assert_eq!(
            read_result(Err(Error::NoDefaultStore)),
            Err("session-storage-unavailable")
        );
        assert_eq!(
            storage_error(Error::NoStorageAccess(Box::new(std::io::Error::other(
                "private-backend-detail"
            )))),
            if cfg!(target_os = "macos") {
                "session-storage-unavailable"
            } else {
                "session-storage-locked"
            }
        );
        assert_eq!(
            clear_result(Err(Error::BadEncoding(vec![42]))),
            Err("session-storage-unavailable")
        );
    }

    #[test]
    #[ignore = "requires an available OS credential store and writes only a disposable public fixture"]
    fn os_store_roundtrip() {
        noninteractive(|| {
            let account = format!("public-fixture-{}", std::process::id());
            let credential =
                entry("com.rice.ui.auth-proof", &account).expect("OS store unavailable");
            assert_eq!(read_result(credential.get_password()), Ok(None));
            credential
                .set_password("public-nonsecret-fixture")
                .expect("OS write failed");
            let value = read_result(credential.get_password());
            let removed = clear_result(credential.delete_credential());
            assert_eq!(removed, Ok(()));
            assert_eq!(value, Ok(Some("public-nonsecret-fixture".into())));
            assert_eq!(read_result(credential.get_password()), Ok(None));
            assert_eq!(clear_result(credential.delete_credential()), Ok(()));
            Ok(())
        })
        .unwrap();
    }
}
