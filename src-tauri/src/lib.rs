//! Aplicativo desktop do IRONLab.
//!
//! A janela é criada aqui (e não no tauri.conf.json) para controlar a navegação:
//! a página só pode mostrar o próprio aplicativo. Links e redirecionamentos para
//! fora são bloqueados, então um conteúdo malicioso não consegue trocar a
//! interface por uma página falsa dentro da janela do IRONLab.

use tauri::{webview::Url, WebviewUrl, WebviewWindowBuilder};

/// Endereços que a janela principal pode exibir.
fn navigation_allowed(url: &Url) -> bool {
    match url.scheme() {
        // Arquivos do próprio app (macOS/Linux: tauri://localhost; Windows: http://tauri.localhost).
        "tauri" => url.host_str() == Some("localhost"),
        "http" | "https" => {
            let host = url.host_str().unwrap_or_default();
            host == "tauri.localhost" || (cfg!(debug_assertions) && host == "localhost")
        }
        // about:blank e afins (iframes do captcha usam https e não passam por aqui).
        "about" | "data" | "blob" => false,
        _ => false,
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                .title("IRONLab")
                .inner_size(1440.0, 900.0)
                .min_inner_size(900.0, 620.0)
                .on_navigation(|url| navigation_allowed(url))
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("failed to start IRONLab");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn allowed(url: &str) -> bool {
        navigation_allowed(&Url::parse(url).unwrap())
    }

    #[test]
    fn permite_somente_o_proprio_app() {
        assert!(allowed("tauri://localhost/index.html"));
        assert!(allowed("http://tauri.localhost/"));
        assert!(!allowed("https://evil.example/"));
        assert!(!allowed("https://abc.supabase.co/auth/v1/verify"));
        assert!(!allowed("http://192.168.43.1/"));
        assert!(!allowed("file:///etc/passwd"));
        assert!(!allowed("javascript:alert(1)"));
        assert!(!allowed("tauri://evil/"));
    }
}
