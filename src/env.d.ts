/// <reference types="vite/client" />

declare global {
  /** Versão do package.json, injetada pelo Vite em tempo de build. */
  const __APP_VERSION__: string;

  interface ImportMetaEnv {
    readonly VITE_SUPABASE_URL?: string;
    readonly VITE_SUPABASE_ANON_KEY?: string;
    /** Somente em `npm run dev`: entra com um perfil local, sem Supabase. */
    readonly VITE_DEV_AUTH_BYPASS?: string;
    /** Chave pública (site key) do Cloudflare Turnstile do formulário de adesão. */
    readonly VITE_TURNSTILE_SITE_KEY?: string;
    /**
     * Endereço público do app web (https). No desktop, o formulário de adesão abre
     * nele, no navegador, e os links de e-mail enviados pelo desktop voltam para ele.
     */
    readonly VITE_PUBLIC_WEB_URL?: string;
    /** Prazo de análise exibido após o envio do pedido de adesão (dias úteis). */
    readonly VITE_REQUEST_REVIEW_DAYS?: string;
  }
}

export {};
