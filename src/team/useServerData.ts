import { useCallback, useEffect, useRef, useState } from 'react';
import { NetworkError } from '../auth/authApi';
import { readJSON, removeKey, writeJSON } from '../lib/storage';

/** Prefixo das cópias locais dos dados da equipe (apagadas ao sair da conta). */
export const SERVER_CACHE_PREFIX = 'ironlab.cache.';

export type ServerData<T> = {
  data: T | null;
  /** Primeira carga em andamento, ainda sem cópia local. */
  loading: boolean;
  /** Sem conexão: mostrando a última cópia guardada neste aparelho. */
  offline: boolean;
  error: string;
  /** Última carga bem-sucedida (ISO). */
  syncedAt: string | null;
  reload: () => Promise<void>;
  /** Aplica uma mudança local na hora (a resposta do servidor confirma depois). */
  update: (fn: (current: T) => T) => void;
};

type Options<T> = {
  /** Chave da cópia local (inclua conta e equipe); null não guarda cópia. */
  cacheKey: string | null;
  token: string | null;
  load: (token: string) => Promise<T>;
  /** Atualização automática enquanto a tela está visível (padrão: 30 s). */
  intervalMs?: number;
  /** Reduz o que vai para a cópia local (o armazenamento do navegador é pequeno). */
  trimCache?: (data: T) => T;
};

type Cached<T> = { at: string; data: T };

type State<T> = {
  key: string | null;
  data: T | null;
  syncedAt: string | null;
  loading: boolean;
  offline: boolean;
  error: string;
};

/** O que as telas precisam para mostrar a situação da conexão. */
export type SyncState = Pick<ServerData<unknown>, 'offline' | 'error' | 'syncedAt' | 'reload'>;

/** Apaga as cópias locais de tarefas, diário e trilha (ao sair da conta). */
export function clearServerCaches(): void {
  try {
    const keys: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key?.startsWith(SERVER_CACHE_PREFIX)) keys.push(key);
    }
    keys.forEach(removeKey);
  } catch {
    /* armazenamento indisponível */
  }
}

/**
 * Dados da equipe vindos do servidor: carrega ao abrir, atualiza sozinho a cada
 * `intervalMs` e ao voltar para a janela, e guarda uma cópia para consulta sem
 * internet. Respostas que chegam depois de uma mudança local são descartadas
 * (não desfazem o que a pessoa acabou de fazer).
 */
export function useServerData<T>({ cacheKey, token, load, intervalMs = 30_000, trimCache }: Options<T>): ServerData<T> {
  const fullKey = cacheKey ? `${SERVER_CACHE_PREFIX}${cacheKey}` : null;
  const [state, setState] = useState<State<T>>(() => {
    const cached = fullKey ? readJSON<Cached<T> | null>(fullKey, null) : null;
    return {
      key: fullKey,
      data: cached?.data ?? null,
      syncedAt: cached?.at ?? null,
      loading: !cached,
      offline: false,
      error: '',
    };
  });
  const tokenRef = useRef(token);
  const loadRef = useRef(load);
  const trimRef = useRef(trimCache);
  const keyRef = useRef(fullKey);
  const mutation = useRef(0);
  const lastLoad = useRef(0);
  useEffect(() => {
    tokenRef.current = token;
    loadRef.current = load;
    trimRef.current = trimCache;
    keyRef.current = fullKey;
  });

  // Outra conta ou equipe: recomeça a partir da cópia dela.
  if (state.key !== fullKey) {
    const cached = fullKey ? readJSON<Cached<T> | null>(fullKey, null) : null;
    setState({ key: fullKey, data: cached?.data ?? null, syncedAt: cached?.at ?? null, loading: !cached, offline: false, error: '' });
  }

  const reload = useCallback(async () => {
    const current = tokenRef.current;
    if (!current) {
      setState((s) => ({ ...s, loading: false, offline: true }));
      return;
    }
    const startedAt = mutation.current;
    const key = keyRef.current;
    lastLoad.current = Date.now();
    try {
      const data = await loadRef.current(current);
      if (startedAt !== mutation.current || key !== keyRef.current) return;
      const at = new Date().toISOString();
      if (key) writeJSON(key, { at, data: trimRef.current ? trimRef.current(data) : data } satisfies Cached<T>);
      setState((s) => ({ ...s, data, syncedAt: at, loading: false, offline: false, error: '' }));
    } catch (error) {
      if (key !== keyRef.current) return;
      if (error instanceof NetworkError) setState((s) => ({ ...s, loading: false, offline: true }));
      else setState((s) => ({ ...s, loading: false, error: error instanceof Error ? error.message : 'Não foi possível carregar.' }));
    }
  }, []);

  const update = useCallback((fn: (current: T) => T) => {
    mutation.current += 1;
    setState((s) => (s.data === null ? s : { ...s, data: fn(s.data) }));
  }, []);

  useEffect(() => {
    void reload();
  }, [reload, fullKey]);

  useEffect(() => {
    const visible = () => typeof document === 'undefined' || document.visibilityState === 'visible';
    const timer = window.setInterval(() => {
      if (visible()) void reload();
    }, intervalMs);
    const onFocus = () => {
      if (visible() && Date.now() - lastLoad.current > 5_000) void reload();
    };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, [reload, intervalMs]);

  return {
    data: state.data,
    loading: state.loading,
    offline: state.offline,
    error: state.error,
    syncedAt: state.syncedAt,
    reload,
    update,
  };
}
