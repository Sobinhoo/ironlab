/**
 * Acesso seguro ao localStorage. Navegadores em modo privado, cotas cheias ou
 * políticas do WebView podem lançar exceções; aqui elas viram valores padrão.
 */

export function readString(key: string, fallback: string): string {
  try {
    return window.localStorage.getItem(key) ?? fallback;
  } catch {
    return fallback;
  }
}

export function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

/** Retorna `false` quando o navegador recusa a gravação (cota ou bloqueio). */
export function writeString(key: string, value: string): boolean {
  try {
    window.localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function writeJSON(key: string, value: unknown): boolean {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeKey(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* armazenamento indisponível */
  }
}

export function readNumber(key: string, fallback: number): number {
  const value = Number(readString(key, String(fallback)));
  return Number.isFinite(value) ? value : fallback;
}

export function readBoolean(key: string, fallback: boolean): boolean {
  const raw = readString(key, String(fallback));
  return raw === 'true' ? true : raw === 'false' ? false : fallback;
}
