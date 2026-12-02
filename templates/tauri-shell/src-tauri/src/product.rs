use serde::Deserialize;
use tauri::Url;

#[derive(Deserialize)]
struct Product {
    server: Server,
    oidc: Oidc,
}

#[derive(Deserialize)]
struct Server {
    enabled: bool,
    url: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Oidc {
    enabled: bool,
    authorization_endpoint: String,
}

fn configured_url(value: &str) -> Result<Url, &'static str> {
    let url = Url::parse(value).map_err(|_| "oidc-loopback-configuration")?;
    if url.scheme() != "https"
        || url.host_str().is_none()
        || url
            .host_str()
            .is_some_and(|host| host.ends_with(".invalid"))
        || !url.username().is_empty()
        || url.password().is_some()
        || url.query().is_some()
        || url.fragment().is_some()
    {
        return Err("oidc-loopback-configuration");
    }
    Ok(url)
}

fn authorize(config: &str, value: &str) -> Result<(), &'static str> {
    let product: Product =
        serde_json::from_str(config).map_err(|_| "oidc-loopback-configuration")?;
    if !product.server.enabled || !product.oidc.enabled {
        return Err("oidc-loopback-disabled");
    }
    configured_url(&product.server.url)?;
    let endpoint = configured_url(&product.oidc.authorization_endpoint)?;
    let candidate = Url::parse(value).map_err(|_| "oidc-loopback-url")?;
    if candidate.origin() != endpoint.origin()
        || (candidate.path() != endpoint.path()
            && !keycloak_sibling_paths(endpoint.path()).iter().any(|path| path == candidate.path()))
    {
        return Err("oidc-loopback-url");
    }
    Ok(())
}

// A Keycloak password reset starts at the realm's forgot-credentials endpoint, and registration on Keycloak before 26.1
// at its registrations endpoint, both siblings of the configured authorization endpoint (core keycloakRequest); no
// other path of the authorization origin is opened.
fn keycloak_sibling_paths(path: &str) -> Vec<String> {
    path.strip_suffix("/protocol/openid-connect/auth")
        .map(|realm| {
            ["forgot-credentials", "registrations"]
                .iter()
                .map(|name| format!("{realm}/protocol/openid-connect/{name}"))
                .collect()
        })
        .unwrap_or_default()
}

pub fn authorize_url(value: &str) -> Result<(), &'static str> {
    authorize(include_str!("../../product.config.json"), value)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_configuration_disables_browser_access() {
        assert_eq!(
            authorize_url("https://identity.example/authorize"),
            Err("oidc-loopback-disabled")
        );
    }

    #[test]
    fn authorization_is_bound_to_the_configured_endpoint() {
        let config = r#"{"server":{"enabled":true,"url":"https://product.example"},"oidc":{"enabled":true,"authorizationEndpoint":"https://identity.example/authorize"}}"#;
        assert!(authorize(config, "https://identity.example/authorize?state=public").is_ok());
        for value in [
            "http://identity.example/authorize",
            "https://other.example/authorize",
            "https://identity.example/wrong",
        ] {
            assert_eq!(authorize(config, value), Err("oidc-loopback-url"));
        }
        assert_eq!(
            authorize(
                &config.replace("product.example", "REPLACE_ME_SERVER.invalid"),
                "https://identity.example/authorize"
            ),
            Err("oidc-loopback-configuration")
        );
    }

    #[test]
    fn keycloak_reset_and_registration_open_only_the_sibling_endpoints() {
        let config = r#"{"server":{"enabled":true,"url":"https://product.example"},"oidc":{"enabled":true,"authorizationEndpoint":"https://identity.example/realms/product/protocol/openid-connect/auth"}}"#;
        assert!(authorize(
            config,
            "https://identity.example/realms/product/protocol/openid-connect/auth?state=public"
        )
        .is_ok());
        assert!(authorize(
            config,
            "https://identity.example/realms/product/protocol/openid-connect/forgot-credentials?state=public"
        )
        .is_ok());
        assert!(authorize(
            config,
            "https://identity.example/realms/product/protocol/openid-connect/registrations?state=public"
        )
        .is_ok());
        for value in [
            "https://other.example/realms/product/protocol/openid-connect/forgot-credentials",
            "https://identity.example/realms/other/protocol/openid-connect/forgot-credentials",
            "https://identity.example/realms/product/protocol/openid-connect/token",
        ] {
            assert_eq!(authorize(config, value), Err("oidc-loopback-url"));
        }
        let plain = r#"{"server":{"enabled":true,"url":"https://product.example"},"oidc":{"enabled":true,"authorizationEndpoint":"https://identity.example/authorize"}}"#;
        assert_eq!(
            authorize(plain, "https://identity.example/forgot-credentials"),
            Err("oidc-loopback-url")
        );
    }
}
