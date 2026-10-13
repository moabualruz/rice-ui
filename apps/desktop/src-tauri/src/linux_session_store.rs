// oo7's unstable API is exact-pinned; upgrades require the peer and private gnome-keyring proofs.
use oo7::{
    crypto,
    dbus::{api, Error, ServiceError},
    ContentType, Key,
};
use std::{collections::HashMap, time::Duration};
use zbus::{zvariant::OwnedObjectPath, Connection};

fn bus_error(error: zbus::Error) -> &'static str {
    match error {
        zbus::Error::MethodError(name, _, _)
            if name.as_str() == "org.freedesktop.Secret.Error.IsLocked"
                || name.as_str() == "org.freedesktop.DBus.Error.AccessDenied" =>
        {
            "session-storage-locked"
        }
        _ => "session-storage-unavailable",
    }
}

fn storage_error(error: Error) -> &'static str {
    match error {
        Error::Service(ServiceError::IsLocked(_)) | Error::Dismissed => "session-storage-locked",
        Error::ZBus(error) | Error::Service(ServiceError::ZBus(error)) => bus_error(error),
        _ => "session-storage-unavailable",
    }
}

async fn reject_prompt(
    connection: &Connection,
    prompt: OwnedObjectPath,
) -> Result<(), &'static str> {
    if prompt.as_str() == "/" {
        return Ok(());
    }
    if let Ok(proxy) = zbus::Proxy::new(
        connection,
        "org.freedesktop.secrets",
        prompt,
        "org.freedesktop.Secret.Prompt",
    )
    .await
    {
        let _ = proxy.call::<_, _, ()>("Dismiss", &()).await;
    }
    Err("session-storage-locked")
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
    let connection = Connection::session().await.map_err(bus_error)?;
    execute_on(&connection, service, account, operation).await
}

async fn execute_on(
    connection: &Connection,
    service: &str,
    account: &str,
    operation: Operation<'_>,
) -> Result<Option<String>, &'static str> {
    let ss = api::Service::new(connection).await.map_err(storage_error)?;
    let private_key = Key::generate_private_key().map_err(|_| "session-storage-unavailable")?;
    let public_key =
        Key::generate_public_key(&private_key).map_err(|_| "session-storage-unavailable")?;
    let (server_key, session) = ss
        .open_session(Some(public_key))
        .await
        .map_err(storage_error)?;
    let server_key = server_key.ok_or("session-storage-unavailable")?;
    let aes_key = Key::generate_aes_key(&private_key, &server_key)
        .map_err(|_| "session-storage-unavailable")?;
    if session.inner().path().as_str() == "/" {
        return Err("session-storage-unavailable");
    }
    let collection = ss
        .read_alias("default")
        .await
        .map_err(storage_error)?
        .ok_or("session-storage-unavailable")?;
    if collection.is_locked().await.map_err(storage_error)? {
        return Err("session-storage-locked");
    }
    let attributes = HashMap::from([("service", service), ("username", account)]);
    let items = collection
        .search_items(&attributes)
        .await
        .map_err(storage_error)?;
    if items.len() > 1 {
        return Err("session-storage-unavailable");
    }
    if let Some(item) = items.first() {
        if item.is_locked().await.map_err(storage_error)? {
            return Err("session-storage-locked");
        }
    }
    match operation {
        Operation::Get => match items.first() {
            Some(item) => {
                let secret: api::DBusSecretInner = item
                    .inner()
                    .call("GetSecret", &(&session,))
                    .await
                    .map_err(bus_error)?;
                if secret.0.as_str() != session.inner().path().as_str() || secret.1.len() != 16 {
                    return Err("session-storage-unavailable");
                }
                let plaintext = crypto::decrypt(&secret.2, &aes_key, &secret.1)
                    .map_err(|_| "session-storage-unavailable")?;
                std::str::from_utf8(&plaintext)
                    .map(|token| Some(token.to_owned()))
                    .map_err(|_| "session-storage-unavailable")
            }
            None => Ok(None),
        },
        Operation::Set(token) => {
            let iv = crypto::generate_iv().map_err(|_| "session-storage-unavailable")?;
            let ciphertext = crypto::encrypt(token.as_bytes(), &aes_key, &iv)
                .map_err(|_| "session-storage-unavailable")?;
            let secret = api::DBusSecretInner(
                session.inner().path().to_owned().into(),
                iv,
                ciphertext,
                ContentType::Text,
            );
            let properties =
                api::Properties::for_item(&format!("keyring:{account}@{service}"), &attributes);
            let (item, prompt): (OwnedObjectPath, OwnedObjectPath) = collection
                .inner()
                .call("CreateItem", &(properties, secret, true))
                .await
                .map_err(bus_error)?;
            reject_prompt(connection, prompt).await?;
            if item.as_str() == "/" {
                return Err("session-storage-unavailable");
            }
            Ok(None)
        }
        Operation::Clear => {
            if let Some(item) = items.first() {
                let prompt = item.inner().call("Delete", &()).await.map_err(bus_error)?;
                reject_prompt(connection, prompt).await?;
            }
            Ok(None)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{Arc, Mutex};
    use zbus::zvariant::{OwnedValue, Value};

    const COLLECTION: &str = "/org/freedesktop/secrets/collection/fixture";
    const ITEM: &str = "/org/freedesktop/secrets/collection/fixture/item";
    const PROMPT: &str = "/org/freedesktop/secrets/prompt/fixture";

    #[derive(Default)]
    struct ProviderState {
        key: Option<Key>,
        prompt: bool,
        present: bool,
        locked: bool,
        malformed_iv: bool,
        token: Vec<u8>,
        opened: usize,
        created: usize,
        deleted: usize,
        prompted: usize,
        dismissed: usize,
    }

    struct FakeService(Arc<Mutex<ProviderState>>);
    struct FakeCollection(Arc<Mutex<ProviderState>>);
    struct FakeItem(Arc<Mutex<ProviderState>>);
    struct FakePrompt(Arc<Mutex<ProviderState>>);

    fn path(value: &str) -> OwnedObjectPath {
        value.try_into().unwrap()
    }

    #[zbus::interface(name = "org.freedesktop.Secret.Service")]
    impl FakeService {
        fn open_session(&self, algorithm: &str, input: Value<'_>) -> (OwnedValue, OwnedObjectPath) {
            assert_eq!(algorithm, "dh-ietf1024-sha256-aes128-cbc-pkcs7");
            let client_key = Key::new(Vec::<u8>::try_from(input).unwrap());
            let private = Key::generate_private_key().unwrap();
            let public = Key::generate_public_key(&private).unwrap();
            let mut state = self.0.lock().unwrap();
            state.key = Some(Key::generate_aes_key(&private, &client_key).unwrap());
            state.opened += 1;
            (
                public.into(),
                path("/org/freedesktop/secrets/session/fixture"),
            )
        }

        fn read_alias(&self, alias: &str) -> OwnedObjectPath {
            assert_eq!(alias, "default");
            path(COLLECTION)
        }
    }

    #[zbus::interface(name = "org.freedesktop.Secret.Collection")]
    impl FakeCollection {
        #[zbus(property)]
        fn locked(&self) -> bool {
            self.0.lock().unwrap().locked
        }

        fn search_items(&self, attributes: HashMap<String, String>) -> Vec<OwnedObjectPath> {
            assert_eq!(attributes.get("service").unwrap(), "com.rice.ui.auth-proof");
            assert_eq!(attributes.get("username").unwrap(), "public-fixture");
            if self.0.lock().unwrap().present {
                vec![path(ITEM)]
            } else {
                vec![]
            }
        }

        fn create_item(
            &self,
            properties: api::Properties,
            secret: api::DBusSecretInner,
            replace: bool,
        ) -> (OwnedObjectPath, OwnedObjectPath) {
            assert!(replace);
            assert_eq!(
                properties.label(),
                "keyring:public-fixture@com.rice.ui.auth-proof"
            );
            assert_eq!(
                properties.attributes().unwrap().get("username").unwrap(),
                "public-fixture"
            );
            assert_eq!(
                secret.0.as_str(),
                "/org/freedesktop/secrets/session/fixture"
            );
            assert_eq!(secret.1.len(), 16);
            assert_eq!(secret.3, ContentType::Text);
            assert_ne!(secret.2, b"public-nonsecret-fixture");
            let mut state = self.0.lock().unwrap();
            state.created += 1;
            let plaintext =
                crypto::decrypt(&secret.2, state.key.as_ref().unwrap(), &secret.1).unwrap();
            assert_eq!(plaintext.as_slice(), b"public-nonsecret-fixture");
            if state.prompt {
                (path("/"), path(PROMPT))
            } else {
                state.present = true;
                state.token = plaintext.to_vec();
                (path(ITEM), path("/"))
            }
        }
    }

    #[zbus::interface(name = "org.freedesktop.Secret.Item")]
    impl FakeItem {
        #[zbus(property)]
        fn locked(&self) -> bool {
            false
        }

        fn get_secret(&self, session: OwnedObjectPath) -> api::DBusSecretInner {
            let state = self.0.lock().unwrap();
            let iv = crypto::generate_iv().unwrap();
            let ciphertext =
                crypto::encrypt(&state.token, state.key.as_ref().unwrap(), &iv).unwrap();
            api::DBusSecretInner(
                session,
                if state.malformed_iv { vec![] } else { iv },
                ciphertext,
                ContentType::Text,
            )
        }

        fn delete(&self) -> OwnedObjectPath {
            let mut state = self.0.lock().unwrap();
            state.deleted += 1;
            if state.prompt {
                path(PROMPT)
            } else {
                state.present = false;
                path("/")
            }
        }
    }

    #[zbus::interface(name = "org.freedesktop.Secret.Prompt")]
    impl FakePrompt {
        fn prompt(&self, _window_id: &str) {
            self.0.lock().unwrap().prompted += 1;
        }
        fn dismiss(&self) {
            self.0.lock().unwrap().dismissed += 1;
        }
    }

    async fn fake_provider(state: Arc<Mutex<ProviderState>>) -> (Connection, Connection) {
        let (server, client) = tokio::net::UnixStream::pair().unwrap();
        let server = zbus::connection::Builder::unix_stream(server)
            .server(zbus::Guid::generate())
            .unwrap()
            .p2p()
            .serve_at("/org/freedesktop/secrets", FakeService(state.clone()))
            .unwrap()
            .serve_at(COLLECTION, FakeCollection(state.clone()))
            .unwrap()
            .serve_at(ITEM, FakeItem(state.clone()))
            .unwrap()
            .serve_at(PROMPT, FakePrompt(state))
            .unwrap()
            .build();
        let client = zbus::connection::Builder::unix_stream(client).p2p().build();
        let (server, client) = tokio::join!(server, client);
        (server.unwrap(), client.unwrap())
    }

    async fn fake_run(
        client: &Connection,
        operation: Operation<'_>,
    ) -> Result<Option<String>, &'static str> {
        tokio::time::timeout(
            Duration::from_secs(5),
            execute_on(
                client,
                "com.rice.ui.auth-proof",
                "public-fixture",
                operation,
            ),
        )
        .await
        .unwrap()
    }

    #[tokio::test]
    async fn returned_prompts_are_dismissed_without_prompting() {
        let state = Arc::new(Mutex::new(ProviderState {
            prompt: true,
            present: true,
            ..Default::default()
        }));
        let (_server, client) = fake_provider(state.clone()).await;
        for operation in [Operation::Set("public-nonsecret-fixture"), Operation::Clear] {
            assert_eq!(
                fake_run(&client, operation).await,
                Err("session-storage-locked")
            );
        }
        let state = state.lock().unwrap();
        assert_eq!(
            (
                state.created,
                state.deleted,
                state.dismissed,
                state.prompted
            ),
            (1, 1, 2, 0)
        );
        assert_eq!(state.opened, 2);
    }

    #[tokio::test]
    async fn encrypted_roundtrip_and_idempotent_clear_without_prompting() {
        let state = Arc::new(Mutex::new(ProviderState::default()));
        let (_server, client) = fake_provider(state.clone()).await;
        assert_eq!(fake_run(&client, Operation::Get).await, Ok(None));
        assert_eq!(
            fake_run(&client, Operation::Set("public-nonsecret-fixture")).await,
            Ok(None)
        );
        assert_eq!(
            fake_run(&client, Operation::Get).await,
            Ok(Some("public-nonsecret-fixture".into()))
        );
        assert_eq!(fake_run(&client, Operation::Clear).await, Ok(None));
        assert_eq!(fake_run(&client, Operation::Clear).await, Ok(None));
        let state = state.lock().unwrap();
        assert_eq!(
            (
                state.created,
                state.deleted,
                state.dismissed,
                state.prompted
            ),
            (1, 1, 0, 0)
        );
        assert_eq!(state.opened, 5);
    }

    #[tokio::test]
    async fn locked_provider_and_malformed_secret_fail_closed() {
        let state = Arc::new(Mutex::new(ProviderState {
            locked: true,
            present: true,
            ..Default::default()
        }));
        let (_server, client) = fake_provider(state.clone()).await;
        for operation in [
            Operation::Get,
            Operation::Set("public-nonsecret-fixture"),
            Operation::Clear,
        ] {
            assert_eq!(
                fake_run(&client, operation).await,
                Err("session-storage-locked")
            );
        }
        {
            let mut state = state.lock().unwrap();
            assert_eq!((state.created, state.deleted, state.prompted), (0, 0, 0));
            state.locked = false;
            state.malformed_iv = true;
        }
        assert_eq!(
            fake_run(&client, Operation::Get).await,
            Err("session-storage-unavailable")
        );
    }

    #[tokio::test]
    async fn invalid_account_rejected_before_bus_connection() {
        assert_eq!(
            run("com.rice.ui.auth-proof", "", Operation::Get).await,
            Err("session-storage-account")
        );
    }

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
        let connection = Connection::session().await.unwrap();
        let ss = api::Service::new(&connection).await.unwrap();
        let collection = ss.read_alias("default").await.unwrap().unwrap();
        let (locked, prompt): (Vec<OwnedObjectPath>, OwnedObjectPath) = ss
            .inner()
            .call("Lock", &(vec![collection.inner().path()],))
            .await
            .unwrap();
        assert_eq!(prompt.as_str(), "/");
        assert_eq!(locked.len(), 1);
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
