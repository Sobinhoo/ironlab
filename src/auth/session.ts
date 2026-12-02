import { readJSON, removeKey, writeJSON } from '../lib/storage';
import type { Me, Session } from './authApi';

const SESSION_KEY = 'ironlab.auth.session.v1';
/** v2: guarda a resposta completa de iron_me (perfil, equipe e termos pendentes). */
const PROFILE_KEY = 'ironlab.auth.profile.v2';

/**
 * Quanto tempo um perfil validado continua aceito sem internet. Ao conectar
 * o computador ao Wi-Fi do Control Hub a internet some; a equipe precisa
 * continuar usando mapa, telemetria e sessões no robô.
 */
export const OFFLINE_GRACE_MS = 7 * 24 * 60 * 60 * 1000;

export type CachedProfile = { userId: string; me: Me; validatedAt: number };

export function readStoredSession(): Session | null {
  const value = readJSON<unknown>(SESSION_KEY, null);
  if (!value || typeof value !== 'object') return null;
  const s = value as Partial<Session>;
  if (
    typeof s.access_token !== 'string' ||
    typeof s.refresh_token !== 'string' ||
    typeof s.expires_at !== 'number' ||
    !s.user ||
    typeof s.user.id !== 'string'
  ) {
    return null;
  }
  return s as Session;
}

export function storeSession(session: Session | null): void {
  if (session) writeJSON(SESSION_KEY, session);
  else removeKey(SESSION_KEY);
}

export function readCachedProfile(): CachedProfile | null {
  const value = readJSON<unknown>(PROFILE_KEY, null);
  if (!value || typeof value !== 'object') return null;
  const cached = value as Partial<CachedProfile>;
  if (
    typeof cached.userId !== 'string' ||
    typeof cached.validatedAt !== 'number' ||
    !cached.me?.profile ||
    !Array.isArray(cached.me.pending_terms)
  ) {
    return null;
  }
  return cached as CachedProfile;
}

export function storeCachedProfile(cached: CachedProfile | null): void {
  if (cached) writeJSON(PROFILE_KEY, cached);
  else removeKey(PROFILE_KEY);
}

/**
 * Conta aceita offline: mesma conta, ativa, equipe não suspensa, sem termos
 * pendentes e validada dentro do prazo.
 */
export function offlineProfileFor(session: Session, now = Date.now()): CachedProfile | null {
  const cached = readCachedProfile();
  if (!cached || cached.userId !== session.user.id || !cached.me.profile.active) return null;
  if (cached.me.team?.status === 'suspended' || cached.me.pending_terms.length > 0) return null;
  if (now - cached.validatedAt > OFFLINE_GRACE_MS) return null;
  return cached;
}
