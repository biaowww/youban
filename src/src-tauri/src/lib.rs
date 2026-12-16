fn parse_external_url(url: &str) -> Result<tauri::Url, String> {
    let parsed = tauri::Url::parse(url).map_err(|_| "外部链接无效".to_string())?;
    let local = matches!(parsed.host_str(), Some("127.0.0.1" | "localhost"));
    if parsed.scheme() != "https" && !(parsed.scheme() == "http" && local) {
        return Err("外部链接协议不受允许".to_string());
    }
    Ok(parsed)
}

#[tauri::command]
fn open_external(url: String) -> Result<(), String> {
    let parsed = parse_external_url(&url)?;
    tauri_plugin_opener::open_url(parsed.as_str(), None::<&str>).map_err(|e| e.to_string())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![open_external])
        .run(tauri::generate_context!())
        .expect("启动 Tauri 应用失败");
}

#[cfg(test)]
mod tests {
    use super::parse_external_url;

    #[test]
    fn accepts_https_and_loopback_http() {
        assert!(parse_external_url("https://steamcommunity.com/openid/login").is_ok());
        assert!(parse_external_url("http://127.0.0.1:8787/callback").is_ok());
        assert!(parse_external_url("http://localhost:8787/callback").is_ok());
    }

    #[test]
    fn rejects_unsafe_or_external_insecure_urls() {
        assert!(parse_external_url("file:///etc/passwd").is_err());
        assert!(parse_external_url("javascript:alert(1)").is_err());
        assert!(parse_external_url("http://evil.test").is_err());
        assert!(parse_external_url("not a url").is_err());
    }
}
