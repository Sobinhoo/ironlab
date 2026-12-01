/// <reference types="vite/client" />

declare global {
  /** Versão do package.json, injetada pelo Vite em tempo de build. */
  const __APP_VERSION__: string;

  interface ImportMetaEnv {
    readonly VITE_SUPABASE_URL?: string;
    readonly VITE_SUPABASE_ANON_KEY?: string;
    /** Somente em `npm run dev`: entra com um perfil local, sem Supabase. */
    readonly VITE_DEV_AUTH_BYPASS?: string;
  }
}

export {};
