//! Aplicativo desktop do IRONLab.
//!
//! A janela é criada aqui (e não no tauri.conf.json) para controlar a navegação:
//! a página só pode mostrar o próprio aplicativo. Links e redirecionamentos para
//! fora são bloqueados, então um conteúdo malicioso não consegue trocar a
//! interface por uma página falsa dentro da janela do IRONLab.
//!
//! A única exceção é o site público do IRONLab (VITE_PUBLIC_WEB_URL, definido no
//! build): ele abre no navegador padrão, fora da janela. É por lá que o técnico
//! preenche o pedido de adesão, cuja verificação anti-robô só vale no site.

use tauri::{webview::Url, WebviewUrl, WebviewWindowBuilder};

/// Site público do IRONLab, gravado no binário durante o build.
const PUBLIC_WEB_URL: Option<&str> = option_env!("VITE_PUBLIC_WEB_URL");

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

/// Endereços que abrem no navegador padrão: só páginas HTTPS do site público.
fn opens_in_browser(url: &Url, public_web: Option<&str>) -> bool {
    let Some(site) = public_web.and_then(|value| Url::parse(value.trim()).ok()) else {
        return false;
    };
    site.scheme() == "https" && url.scheme() == "https" && url.origin() == site.origin()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                .title("IRONLab")
                .inner_size(1440.0, 900.0)
                .min_inner_size(900.0, 620.0)
                .on_navigation(|url| {
                    if navigation_allowed(url) {
                        return true;
                    }
                    if opens_in_browser(url, PUBLIC_WEB_URL) {
                        // Melhor esforço: sem navegador padrão, nada acontece e o
                        // app mostra o endereço para a pessoa copiar.
                        let _ = open::that_detached(url.as_str());
                    }
                    false
                })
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

    #[test]
    fn abre_no_navegador_somente_o_site_publico() {
        let site = Some("https://ironlab-sand.vercel.app");
        let opens = |url: &str| opens_in_browser(&Url::parse(url).unwrap(), site);
        assert!(opens("https://ironlab-sand.vercel.app/?solicitar"));
        assert!(opens("https://ironlab-sand.vercel.app/"));
        assert!(!opens("http://ironlab-sand.vercel.app/"));
        assert!(!opens("https://ironlab-sand.vercel.app.evil.example/"));
        assert!(!opens(
            "https://evil.example/?https://ironlab-sand.vercel.app"
        ));
        assert!(!opens("https://abc.supabase.co/auth/v1/verify"));
        assert!(!opens("tauri://localhost/"));

        let url = Url::parse("https://ironlab-sand.vercel.app/").unwrap();
        assert!(!opens_in_browser(&url, None));
        assert!(!opens_in_browser(&url, Some("")));
        assert!(!opens_in_browser(
            &url,
            Some("http://ironlab-sand.vercel.app")
        ));
    }

    #[test]
    fn site_publico_nunca_abre_dentro_da_janela() {
        assert!(!allowed("https://ironlab-sand.vercel.app/?solicitar"));
    }
}
