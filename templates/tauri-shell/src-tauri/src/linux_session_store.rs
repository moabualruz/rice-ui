use secret_service::{EncryptionType, Error, SecretService};
use std::{collections::HashMap, time::Duration};

fn storage_error(error: Error) -> &'static str {
    match error {
        Error::Locked => "session-storage-locked",
        _ => "session-storage-unavailable",
    }
}

pub(super) enum Operation<'a> {
    Get,
    Set(&'a str),
    Clear,
}

pub(super) async fn run(
    service: &str,
    account: &str,
    operation: Operation<'_>,
) -> Result<Option<String>, &'static str> {
    if !super::account_valid(account) {
        return Err("session-storage-account");
    }
    tokio::time::timeout(Duration::from_secs(5), execute(service, account, operation))
        .await
        .map_err(|_| "session-storage-unavailable")?
}

async fn execute(
    service: &str,
    account: &str,
    operation: Operation<'_>,
) -> Result<Option<String>, &'static str> {
    let ss = SecretService::connect(EncryptionType::Dh)
        .await
        .map_err(storage_error)?;
    let collection = ss.get_default_collection().await.map_err(storage_error)?;
    collection.ensure_unlocked().await.map_err(storage_error)?;
    let attributes = HashMap::from([("service", service), ("username", account)]);
    let items = collection
        .search_items(attributes.clone())
        .await
        .map_err(storage_error)?;
    if items.len() > 1 {
        return Err("session-storage-unavailable");
    }
    if let Some(item) = items.first() {
        item.ensure_unlocked().await.map_err(storage_error)?;
    }
    match operation {
        Operation::Get => match items.first() {
            Some(item) => String::from_utf8(item.get_secret().await.map_err(storage_error)?)
                .map(Some)
                .map_err(|_| "session-storage-unavailable"),
            None => Ok(None),
        },
        Operation::Set(token) => {
            collection
                .create_item(
                    &format!("keyring:{account}@{service}"),
                    attributes,
                    token.as_bytes(),
                    true,
                    "text/plain",
                )
                .await
                .map_err(storage_error)?;
            Ok(None)
        }
        Operation::Clear => {
            if let Some(item) = items.first() {
                item.delete().await.map_err(storage_error)?;
            }
            Ok(None)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    #[ignore = "requires a private Secret Service session, never the owner's collection"]
    async fn private_service_roundtrip_and_locked_failure() {
        let service = "com.rice.ui.auth-proof";
        let account = format!("public-fixture-{}", std::process::id());
        assert_eq!(run(service, &account, Operation::Get).await, Ok(None));
        assert_eq!(
            run(
                service,
                &account,
                Operation::Set("public-nonsecret-fixture")
            )
            .await,
            Ok(None)
        );
        assert_eq!(
            run(service, &account, Operation::Get).await,
            Ok(Some("public-nonsecret-fixture".into()))
        );
        assert_eq!(run(service, &account, Operation::Clear).await, Ok(None));
        assert_eq!(run(service, &account, Operation::Get).await, Ok(None));
        assert_eq!(run(service, &account, Operation::Clear).await, Ok(None));
        let ss = SecretService::connect(EncryptionType::Dh).await.unwrap();
        let collection = ss.get_default_collection().await.unwrap();
        collection.lock().await.unwrap();
        for operation in [
            Operation::Get,
            Operation::Set("public-nonsecret-fixture"),
            Operation::Clear,
        ] {
            assert_eq!(
                run(service, &account, operation).await,
                Err("session-storage-locked")
            );
        }
    }

    #[tokio::test]
    #[ignore = "requires a private D-Bus session with no Secret Service provider"]
    async fn absent_service_fails_closed() {
        assert_eq!(
            run("com.rice.ui.auth-proof", "public-fixture", Operation::Get).await,
            Err("session-storage-unavailable")
        );
    }
}
