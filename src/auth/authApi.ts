/**
 * Cliente REST mínimo do Supabase (Auth + PostgREST + Edge Functions).
 * A chave usada aqui é a publishable/anon — nunca a service role.
 */

import type { TeamRequestInput } from '../../supabase/functions/_shared/teamRequest';
import { isDesktopApp, PUBLIC_WEB_URL } from '../lib/platform';

export type Role = 'admin_geral' | 'tecnico' | 'estudante';

export type Profile = { id: string; display_name: string; role: Role; active: boolean; protected: boolean };

export type Team = {
  id: string;
  name: string;
  ftc_number: number;
  status: 'active' | 'suspended';
  seat_limit: number;
  seats_used: number;
  /** Cores do mapa escolhidas pelo técnico (null = padrão IRONLab). Validar com normalizeMapTheme. */
  map_theme?: unknown;
};

export type TermsKind = 'uso' | 'privacidade' | 'responsabilidade_tecnico';
export type TermsRef = { id: string; kind: TermsKind; version: string; sha256: string };
export type TermsVersion = TermsRef & { body_md: string };

/** Resposta de iron_me: quem está logado, sua equipe e os termos que faltam aceitar. */
export type Me = { profile: Profile; team: Team | null; pending_terms: TermsRef[] };

export type Session = {
  access_token: string;
  refresh_token: string;
  /** Segundos desde a época (Unix). */
  expires_at: number;
  user: { id: string; email?: string };
};

export const ROLE_LABELS: Record<Role, string> = {
  admin_geral: 'Administração geral',
  tecnico: 'Técnico',
  estudante: 'Estudante',
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  admin_geral: 'Aprova equipes, define vagas e acompanha a auditoria de todo o IRONLab.',
  tecnico: 'Responsável pela equipe: convida e gerencia os estudantes.',
  estudante: 'Usa o laboratório da equipe e registra manutenções.',
};

export const TERMS_TITLES: Record<TermsKind, string> = {
  uso: 'Termos de Uso',
  privacidade: 'Política de Privacidade',
  responsabilidade_tecnico: 'Termo de Responsabilidade do Técnico',
};

const endpoint = import.meta.env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
const publicKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const authConfigured = Boolean(endpoint && publicKey);

/** Endereço e chave pública do projeto (para o canal de tempo real). */
export const supabaseEndpoint = { url: endpoint ?? '', apiKey: publicKey ?? '' };

/** Servidor inalcançável (sem internet, DNS, Wi-Fi do robô…). */
export class NetworkError extends Error {
  constructor(message = 'Sem conexão com o servidor do IRONLab.') {
    super(message);
    this.name = 'NetworkError';
  }
}

/** O pedido de adesão tem campos inválidos (mensagens por campo). */
export class ValidationError extends Error {
  errors: Record<string, string>;
  constructor(errors: Record<string, string>) {
    super('Confira os campos destacados.');
    this.name = 'ValidationError';
    this.errors = errors;
  }
}

/** O servidor respondeu e recusou (sessão inválida, sem permissão…). */
export class AuthError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'AuthError';
    this.status = status;
  }
}

function headers(token?: string): Record<string, string> {
  return {
    apikey: publicKey ?? '',
    Authorization: `Bearer ${token ?? publicKey ?? ''}`,
    'Content-Type': 'application/json',
  };
}

/**
 * No Wi-Fi do robô não há internet e o DNS pode demorar a falhar; um limite
 * de tempo evita que a tela de verificação fique presa.
 */
const REQUEST_TIMEOUT_MS = 10_000;

async function request(path: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(`${endpoint}${path}`, { ...init, signal: controller.signal });
  } catch {
    // Distinguir demora de falta de rede ajuda a diagnosticar (e a não culpar o Wi-Fi à toa).
    throw new NetworkError(
      controller.signal.aborted
        ? 'O servidor do IRONLab demorou para responder. Tente de novo em instantes.'
        : undefined
    );
  } finally {
    clearTimeout(timer);
  }
}

async function readBody(response: Response): Promise<Record<string, unknown>> {
  const text = await response.text();
  if (!text) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : { data: parsed };
  } catch {
    return { message: text.slice(0, 300) };
  }
}

const TRANSLATIONS: [RegExp, string][] = [
  [/invalid login credentials/i, 'E-mail ou senha incorretos.'],
  [/email not confirmed/i, 'Confirme seu e-mail antes de entrar.'],
  [/rate limit|too many requests/i, 'Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.'],
  [/password should be at least/i, 'A senha precisa ter pelo menos 8 caracteres.'],
  [/new password should be different/i, 'A nova senha precisa ser diferente da atual.'],
  [/weak password|password is known to be weak/i, 'Senha fraca. Use uma combinação mais longa e menos comum.'],
  [/permission denied for (table|function)/i, 'Sem permissão para esta ação.'],
  [/jwt expired/i, 'Sua sessão expirou. Entre novamente.'],
  [/user already registered|already been registered/i, 'Este e-mail já tem uma conta.'],
];

function messageFrom(body: Record<string, unknown>, fallback: string): string {
  const raw = [body.error_description, body.msg, body.message, body.error].find(
    (value): value is string => typeof value === 'string' && value.length > 0
  );
  if (!raw) return fallback;
  return TRANSLATIONS.find(([pattern]) => pattern.test(raw))?.[1] ?? raw;
}

function toSession(body: Record<string, unknown>, previousUser?: Session['user']): Session {
  const access = body.access_token;
  const refresh = body.refresh_token;
  if (typeof access !== 'string' || typeof refresh !== 'string') {
    throw new AuthError('Resposta de autenticação incompleta.', 500);
  }
  const expiresAt = Number(body.expires_at);
  const expiresIn = Number(body.expires_in);
  const user = body.user as { id?: unknown; email?: unknown } | undefined;
  return {
    access_token: access,
    refresh_token: refresh,
    expires_at:
      Number.isFinite(expiresAt) && expiresAt > 0
        ? expiresAt
        : Math.floor(Date.now() / 1000) + (Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : 3600),
    user:
      user && typeof user.id === 'string'
        ? { id: user.id, ...(typeof user.email === 'string' ? { email: user.email } : {}) }
        : previousUser ?? { id: '' },
  };
}

export async function signInWithPassword(email: string, password: string): Promise<Session> {
  const response = await request('/auth/v1/token?grant_type=password', {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ email: email.trim(), password }),
  });
  const body = await readBody(response);
  if (!response.ok) throw new AuthError(messageFrom(body, 'Não foi possível entrar.'), response.status);
  return toSession(body);
}

export async function refreshSession(session: Session): Promise<Session> {
  const response = await request('/auth/v1/token?grant_type=refresh_token', {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ refresh_token: session.refresh_token }),
  });
  const body = await readBody(response);
  if (!response.ok) throw new AuthError('Sua sessão expirou. Entre novamente.', response.status);
  return toSession(body, session.user);
}

export async function getUser(token: string): Promise<{ id: string; email?: string }> {
  const response = await request('/auth/v1/user', { headers: headers(token) });
  const body = await readBody(response);
  if (!response.ok || typeof body.id !== 'string') {
    throw new AuthError('Sessão inválida. Entre novamente.', response.status);
  }
  return { id: body.id, ...(typeof body.email === 'string' ? { email: body.email } : {}) };
}

/** Revoga o refresh token no servidor. Melhor esforço: falhas são ignoradas. */
export async function signOutRemote(token: string): Promise<void> {
  try {
    await request('/auth/v1/logout', { method: 'POST', headers: headers(token) });
  } catch {
    /* offline: a sessão local é removida de qualquer forma */
  }
}

/**
 * Para onde os links de e-mail devem voltar: no site, o próprio site; no desktop,
 * o site público (VITE_PUBLIC_WEB_URL). Sem destino, o Supabase usa a Site URL.
 */
export function emailRedirectTarget(): string | undefined {
  if (isDesktopApp()) return PUBLIC_WEB_URL || undefined;
  const { protocol, origin } = window.location;
  if (protocol === 'http:' || protocol === 'https:') return origin;
  return undefined;
}

export async function requestPasswordRecovery(email: string): Promise<void> {
  const redirect = emailRedirectTarget();
  const query = redirect ? `?redirect_to=${encodeURIComponent(redirect)}` : '';
  const response = await request(`/auth/v1/recover${query}`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify({ email: email.trim() }),
  });
  if (!response.ok) {
    const body = await readBody(response);
    throw new AuthError(messageFrom(body, 'Não foi possível solicitar a recuperação.'), response.status);
  }
}

export async function updatePassword(token: string, password: string): Promise<void> {
  const response = await request('/auth/v1/user', {
    method: 'PUT',
    headers: headers(token),
    body: JSON.stringify({ password }),
  });
  if (!response.ok) {
    const body = await readBody(response);
    throw new AuthError(messageFrom(body, 'Não foi possível atualizar a senha.'), response.status);
  }
}

/**
 * Chama uma função do banco (RPC). As tabelas são fechadas ao app: tudo passa
 * por funções que conferem papel, equipe e termos no servidor.
 */
export async function rpc<T>(fn: string, token: string | null, args: Record<string, unknown> = {}): Promise<T> {
  const response = await request(`/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: headers(token ?? undefined),
    body: JSON.stringify(args),
  });
  if (!response.ok) {
    const body = await readBody(response);
    if (body.code === '42501') throw new AuthError(messageFrom(body, 'Sem permissão para esta ação.'), 403);
    throw new AuthError(messageFrom(body, `Servidor respondeu HTTP ${response.status}.`), response.status);
  }
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}

export function fetchMe(token: string): Promise<Me> {
  return rpc<Me>('iron_me', token);
}

export function fetchActiveTerms(): Promise<TermsVersion[]> {
  return rpc<TermsVersion[]>('iron_active_terms', null);
}

export function acceptTerms(token: string, ids: string[]): Promise<void> {
  return rpc<void>('iron_accept_terms', token, { p_ids: ids });
}

export async function callFunction<T = unknown>(name: string, token: string | null, payload: unknown): Promise<T> {
  const response = await request(`/functions/v1/${name}`, {
    method: 'POST',
    headers: headers(token ?? undefined),
    body: JSON.stringify(payload),
  });
  const body = await readBody(response);
  if (!response.ok) {
    if (response.status === 400 && body.errors && typeof body.errors === 'object') {
      throw new ValidationError(body.errors as Record<string, string>);
    }
    const fallback =
      response.status === 404
        ? `A função ${name} ainda não foi publicada no Supabase.`
        : `A função ${name} respondeu HTTP ${response.status}.`;
    throw new AuthError(messageFrom(body, fallback), response.status);
  }
  return body as T;
}

/** Envia o pedido de adesão (função pública, protegida por captcha). */
export async function submitTeamRequest(input: TeamRequestInput, captchaToken: string): Promise<void> {
  await callFunction('submit-team-request', null, { request: input, captchaToken });
}
