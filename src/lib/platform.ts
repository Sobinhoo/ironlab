/**
 * Onde o IRONLab está rodando (site ou aplicativo desktop) e o endereço público
 * do site, usado pelo desktop para o formulário de adesão e os links de e-mail.
 */

/** Origem HTTPS válida (sem caminho) ou texto vazio. */
export function normalizeWebUrl(value: string | undefined): string {
  try {
    const url = new URL(String(value ?? '').trim());
    return url.protocol === 'https:' ? url.origin : '';
  } catch {
    return '';
  }
}

/** Endereço público do app web, definido no build do desktop (VITE_PUBLIC_WEB_URL). */
export const PUBLIC_WEB_URL: string = normalizeWebUrl(import.meta.env.VITE_PUBLIC_WEB_URL);

/** Verdadeiro dentro do aplicativo desktop (Tauri: tauri://localhost ou http://tauri.localhost). */
export function isDesktopApp(location: Pick<Location, 'protocol' | 'hostname'> = window.location): boolean {
  return location.protocol === 'tauri:' || location.hostname === 'tauri.localhost';
}

/** Endereço do formulário de adesão no site público. */
export function requestAccessUrl(site: string = PUBLIC_WEB_URL): string {
  return site ? `${site}/?solicitar` : '';
}

/**
 * No desktop, o formulário de adesão abre no navegador: a verificação anti-robô
 * (Cloudflare Turnstile) só é liberada para o domínio do site. O app pede a
 * navegação e o lado nativo (src-tauri) a desvia para o navegador padrão.
 * Devolve false quando o formulário deve abrir dentro do próprio app.
 */
export function openRequestAccessInBrowser(): boolean {
  const url = requestAccessUrl();
  if (!isDesktopApp() || !url) return false;
  window.location.assign(url);
  return true;
}
