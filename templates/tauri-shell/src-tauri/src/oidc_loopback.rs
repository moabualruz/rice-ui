// Adapted from the Rice UI desktop bridge to bind browser access to product configuration.
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use serde::Serialize;
use tauri::Url;
use tauri_plugin_opener::OpenerExt;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::time::timeout;

const MAX_REQUEST: usize = 8192;
const FLOW_TIMEOUT: Duration = Duration::from_secs(120);
const REQUEST_TIMEOUT: Duration = Duration::from_secs(5);
static ACTIVE: AtomicBool = AtomicBool::new(false);

struct ActiveFlow;
impl Drop for ActiveFlow {
    fn drop(&mut self) {
        ACTIVE.store(false, Ordering::Release);
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LoopbackCallback {
    callback_url: String,
    redirect_uri: String,
}

fn forbidden_parameter(name: &str) -> bool {
    matches!(
        name.to_ascii_lowercase().as_str(),
        "access_token" | "refresh_token" | "id_token" | "token" | "code_verifier" | "client_secret"
    )
}

fn single_parameter(url: &Url, name: &str) -> Option<String> {
    let mut values = url.query_pairs().filter(|(key, _)| key == name);
    let value = values.next()?.1.into_owned();
    if values.next().is_some() || value.is_empty() {
        return None;
    }
    Some(value)
}

fn authorization_url(
    value: &str,
    state: &str,
    allow_loopback_http: bool,
) -> Result<Url, &'static str> {
    let error = "oidc-loopback-url";
    if value.len() > 16384
        || state.is_empty()
        || state.len() > 1024
        || !state.bytes().all(|byte| byte.is_ascii_graphic())
    {
        return Err(error);
    }
    let url = Url::parse(value).map_err(|_| error)?;
    let loopback = matches!(url.host_str(), Some("127.0.0.1" | "[::1]" | "localhost"));
    if !(url.scheme() == "https" || (allow_loopback_http && loopback && url.scheme() == "http"))
        || url.host_str().is_none()
        || !url.username().is_empty()
        || url.password().is_some()
        || url.fragment().is_some()
        || url.query_pairs().any(|(key, _)| forbidden_parameter(&key))
        || single_parameter(&url, "state").as_deref() != Some(state)
        || single_parameter(&url, "response_type").as_deref() != Some("code")
        || single_parameter(&url, "code_challenge_method").as_deref() != Some("S256")
        || single_parameter(&url, "redirect_uri").as_deref() != Some("http://127.0.0.1:0/callback")
    {
        return Err(error);
    }
    let challenge = single_parameter(&url, "code_challenge").ok_or(error)?;
    if challenge.len() != 43
        || !challenge
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-' || byte == b'_')
    {
        return Err(error);
    }
    Ok(url)
}

fn callback_from_request(request: &[u8], redirect: &Url, state: &str) -> Option<String> {
    let request = std::str::from_utf8(request).ok()?;
    let mut lines = request.split("\r\n");
    let mut line = lines.next()?.split(' ');
    if line.next()? != "GET" {
        return None;
    }
    let target = line.next()?;
    if !matches!(line.next()?, "HTTP/1.0" | "HTTP/1.1")
        || line.next().is_some()
        || target.split('?').next()? != "/callback"
        || target.contains('#')
    {
        return None;
    }
    let expected_host = format!("127.0.0.1:{}", redirect.port()?);
    let mut host_seen = false;
    for header in lines.take_while(|line| !line.is_empty()) {
        let (name, value) = header.split_once(':')?;
        if name.eq_ignore_ascii_case("host") {
            if host_seen || value.trim() != expected_host {
                return None;
            }
            host_seen = true;
        }
        if name.eq_ignore_ascii_case("transfer-encoding")
            || (name.eq_ignore_ascii_case("content-length") && value.trim() != "0")
        {
            return None;
        }
    }
    if !host_seen {
        return None;
    }
    let callback = redirect.join(target).ok()?;
    if single_parameter(&callback, "state").as_deref() != Some(state)
        || single_parameter(&callback, "code").is_none()
        || callback
            .query_pairs()
            .any(|(key, _)| forbidden_parameter(&key))
        || callback.query_pairs().any(|(key, _)| key == "error")
    {
        return None;
    }
    Some(callback.into())
}

async fn read_callback(stream: &mut TcpStream, redirect: &Url, state: &str) -> Option<String> {
    let mut request = Vec::new();
    loop {
        let mut bytes = [0_u8; 1024];
        let count = stream.read(&mut bytes).await.ok()?;
        if count == 0 || request.len() + count > MAX_REQUEST {
            return None;
        }
        request.extend_from_slice(&bytes[..count]);
        if let Some(end) = request.windows(4).position(|part| part == b"\r\n\r\n") {
            if end + 4 != request.len() {
                return None;
            }
            return callback_from_request(&request, redirect, state);
        }
    }
}

async fn await_callback(
    listener: TcpListener,
    redirect: Url,
    state: &str,
    request_timeout: Duration,
) -> Result<LoopbackCallback, &'static str> {
    loop {
        let (mut stream, _) = listener.accept().await.map_err(|_| "oidc-loopback-io")?;
        let callback = timeout(
            request_timeout,
            read_callback(&mut stream, &redirect, state),
        )
        .await
        .ok()
        .flatten();
        let response = if callback.is_some() {
            "HTTP/1.1 200 OK\r\nContent-Type: text/plain; charset=utf-8\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\nConnection: close\r\nContent-Length: 48\r\n\r\nAuthorization complete. Return to the Rice app.\n"
        } else {
            "HTTP/1.1 400 Bad Request\r\nCache-Control: no-store\r\nConnection: close\r\nContent-Length: 17\r\n\r\nInvalid callback\n"
        };
        let _ = timeout(request_timeout, stream.write_all(response.as_bytes())).await;
        if let Some(callback_url) = callback {
            return Ok(LoopbackCallback {
                callback_url,
                redirect_uri: redirect.into(),
            });
        }
    }
}

#[tauri::command]
pub async fn oidc_loopback_authorize(
    app: tauri::AppHandle,
    authorization_url: String,
    state: String,
    allow_loopback_http: Option<bool>,
) -> Result<LoopbackCallback, &'static str> {
    crate::product::authorize_url(&authorization_url)?;
    let mut url = self::authorization_url(
        &authorization_url,
        &state,
        allow_loopback_http == Some(true),
    )?;
    ACTIVE
        .compare_exchange(false, true, Ordering::AcqRel, Ordering::Acquire)
        .map_err(|_| "oidc-loopback-busy")?;
    let _active = ActiveFlow;
    timeout(FLOW_TIMEOUT, async move {
        let listener = TcpListener::bind((std::net::Ipv4Addr::LOCALHOST, 0))
            .await
            .map_err(|_| "oidc-loopback-io")?;
        let address = listener.local_addr().map_err(|_| "oidc-loopback-io")?;
        let redirect =
            Url::parse(&format!("http://{address}/callback")).map_err(|_| "oidc-loopback-io")?;
        let pairs: Vec<(String, String)> = url
            .query_pairs()
            .filter(|(key, _)| key != "redirect_uri")
            .map(|(key, value)| (key.into_owned(), value.into_owned()))
            .collect();
        url.query_pairs_mut()
            .clear()
            .extend_pairs(pairs)
            .append_pair("redirect_uri", redirect.as_str());
        tauri::async_runtime::spawn_blocking(move || {
            app.opener().open_url(url.as_str(), None::<&str>)
        })
        .await
        .map_err(|_| "oidc-loopback-browser")?
        .map_err(|_| "oidc-loopback-browser")?;
        await_callback(listener, redirect, &state, REQUEST_TIMEOUT).await
    })
    .await
    .map_err(|_| "oidc-loopback-timeout")?
}

#[cfg(test)]
mod tests {
    use super::*;

    fn authorization() -> Url {
        let mut url = Url::parse("https://public.example/authorize").unwrap();
        url.query_pairs_mut().extend_pairs([
            ("state", "public-state"),
            ("response_type", "code"),
            ("code_challenge_method", "S256"),
            (
                "code_challenge",
                "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
            ),
            ("redirect_uri", "http://127.0.0.1:0/callback"),
        ]);
        url
    }

    #[test]
    fn authorization_is_code_s256_and_sanitized() {
        let valid = authorization();
        assert!(authorization_url(valid.as_str(), "public-state", false).is_ok());
        assert_eq!(
            authorization_url(valid.as_str(), "wrong", false),
            Err("oidc-loopback-url")
        );
        for (key, value) in [
            ("code_verifier", "public-verifier"),
            ("access_token", "public-token"),
            ("id_token", "public-token"),
            ("refresh_token", "public-token"),
            ("state", "public-state"),
        ] {
            let mut invalid = valid.clone();
            invalid.query_pairs_mut().append_pair(key, value);
            assert!(authorization_url(invalid.as_str(), "public-state", false).is_err());
        }
        let mut invalid = valid.clone();
        invalid.set_fragment(Some("no"));
        assert!(authorization_url(invalid.as_str(), "public-state", false).is_err());
        invalid.set_fragment(None);
        invalid.set_username("no").unwrap();
        assert!(authorization_url(invalid.as_str(), "public-state", false).is_err());
        let plaintext = valid
            .as_str()
            .replace("https://public.example", "http://127.0.0.1:18790");
        assert!(authorization_url(&plaintext, "public-state", false).is_err());
        assert!(authorization_url(&plaintext, "public-state", true).is_ok());
        assert!(authorization_url(
            &plaintext.replace("127.0.0.1", "public.example"),
            "public-state",
            true
        )
        .is_err());
    }

    async fn send(
        address: std::net::SocketAddr,
        method: &str,
        target: &str,
        extra: &str,
    ) -> String {
        let mut stream = TcpStream::connect(address).await.unwrap();
        stream
            .write_all(
                format!("{method} {target} HTTP/1.1\r\nHost: {address}\r\n{extra}\r\n").as_bytes(),
            )
            .await
            .unwrap();
        let mut response = Vec::new();
        stream.read_to_end(&mut response).await.unwrap();
        String::from_utf8(response).unwrap()
    }

    #[tokio::test]
    async fn wrong_path_state_method_and_oversize_do_not_complete_flow() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let redirect = Url::parse(&format!("http://{address}/callback")).unwrap();
        let task = tokio::spawn(async move {
            await_callback(
                listener,
                redirect,
                "public-state",
                Duration::from_millis(100),
            )
            .await
        });
        for (method, target, extra) in [
            (
                "GET",
                "/wrong?state=public-state&code=public-code",
                String::new(),
            ),
            (
                "GET",
                "/callback?state=wrong&code=public-code",
                String::new(),
            ),
            (
                "POST",
                "/callback?state=public-state&code=public-code",
                String::new(),
            ),
            (
                "GET",
                "/callback?state=public-state&code=public-code",
                format!("X-Large: {}\r\n", "a".repeat(MAX_REQUEST)),
            ),
            (
                "GET",
                "/callback?state=public-state&code=public-code&state=public-state",
                String::new(),
            ),
            (
                "GET",
                "/callback?state=public-state&code=public-code&access_token=public-token",
                String::new(),
            ),
        ] {
            assert!(send(address, method, target, &extra)
                .await
                .starts_with("HTTP/1.1 400"));
            assert!(!task.is_finished());
        }
        let response = send(
            address,
            "GET",
            "/callback?state=public-state&code=public-code",
            "",
        )
        .await;
        assert!(response.starts_with("HTTP/1.1 200"));
        assert!(!response.contains("public-code"));
        let result = task.await.unwrap().unwrap();
        assert_eq!(result.redirect_uri, format!("http://{address}/callback"));
        assert_eq!(
            result.callback_url,
            format!("http://{address}/callback?state=public-state&code=public-code")
        );
        assert!(TcpStream::connect(address).await.is_err());
    }

    #[tokio::test]
    async fn total_timeout_closes_listener_and_partial_connection() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let redirect = Url::parse(&format!("http://{address}/callback")).unwrap();
        let task = tokio::spawn(async move {
            timeout(
                Duration::from_millis(60),
                await_callback(listener, redirect, "public-state", Duration::from_secs(5)),
            )
            .await
        });
        let mut partial = TcpStream::connect(address).await.unwrap();
        partial.write_all(b"GET /callback").await.unwrap();
        assert!(task.await.unwrap().is_err());
        assert!(TcpStream::connect(address).await.is_err());
        let mut byte = [0];
        assert_eq!(partial.read(&mut byte).await.unwrap(), 0);
    }

    #[tokio::test]
    async fn per_request_timeout_allows_later_callback() {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let address = listener.local_addr().unwrap();
        let redirect = Url::parse(&format!("http://{address}/callback")).unwrap();
        let task = tokio::spawn(async move {
            await_callback(
                listener,
                redirect,
                "public-state",
                Duration::from_millis(20),
            )
            .await
        });
        let mut partial = TcpStream::connect(address).await.unwrap();
        partial.write_all(b"GET /callback").await.unwrap();
        let mut response = String::new();
        partial.read_to_string(&mut response).await.unwrap();
        assert!(response.starts_with("HTTP/1.1 400"));
        assert!(send(
            address,
            "GET",
            "/callback?state=public-state&code=public-code",
            ""
        )
        .await
        .starts_with("HTTP/1.1 200"));
        assert!(task.await.unwrap().is_ok());
    }
}
