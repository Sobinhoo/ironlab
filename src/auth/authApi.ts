/**
 * Cliente REST mínimo do Supabase (Auth + PostgREST + Edge Functions).
 * A chave usada aqui é a publishable/anon — nunca a service role.
 */

export type Role = 'owner' | 'admin' | 'mentor' | 'member' | 'viewer';

export type Profile = { id: string; display_name: string; role: Role; active: boolean };

export type Session = {
  access_token: string;
  refresh_token: string;
  /** Segundos desde a época (Unix). */
  expires_at: number;
  user: { id: string; email?: string };
};

export const ROLE_LABELS: Record<Role, string> = {
  owner: 'Proprietário',
  admin: 'Administrador',
  mentor: 'Mentor',
  member: 'Integrante',
  viewer: 'Leitor',
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  owner: 'Controle total, inclusive administradores.',
  admin: 'Gerencia integrantes, convites e acessos.',
  mentor: 'Acompanha e orienta a equipe.',
  member: 'Usa o laboratório e registra manutenções.',
  viewer: 'Consulta, sem gerenciar acessos.',
};

const endpoint = import.meta.env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, '');
const publicKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

export const authConfigured = Boolean(endpoint && publicKey);

/** Servidor inalcançável (sem internet, DNS, Wi-Fi do robô…). */
export class NetworkError extends Error {
  constructor(message = 'Sem conexão com o servidor do IRONLab.') {
    super(message);
    this.name = 'NetworkError';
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
    throw new NetworkError();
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
  [/permission denied for table profiles/i, 'Sem permissão na tabela de perfis. Execute supabase/grants.sql no projeto.'],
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

/** Para onde os links de e-mail devem voltar (apenas em páginas web). */
export function emailRedirectTarget(): string | undefined {
  const { protocol, origin, hostname } = window.location;
  if ((protocol === 'http:' || protocol === 'https:') && hostname !== 'tauri.localhost') return origin;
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

async function rest<T>(path: string, token: string, init: RequestInit = {}): Promise<T> {
  const response = await request(`/rest/v1/${path}`, {
    ...init,
    headers: { ...headers(token), ...(init.headers as Record<string, string> | undefined) },
  });
  if (!response.ok) {
    const body = await readBody(response);
    throw new AuthError(messageFrom(body, `Banco de dados respondeu HTTP ${response.status}.`), response.status);
  }
  const text = await response.text();
  return (text ? JSON.parse(text) : []) as T;
}

export async function fetchProfile(token: string, userId: string): Promise<Profile | null> {
  const rows = await rest<Profile[]>(
    `profiles?select=id,display_name,role,active&id=eq.${encodeURIComponent(userId)}`,
    token
  );
  return rows[0] ?? null;
}

export function listProfiles(token: string): Promise<Profile[]> {
  return rest<Profile[]>('profiles?select=id,display_name,role,active&order=display_name', token);
}

export async function updateProfile(
  token: string,
  id: string,
  patch: Partial<Pick<Profile, 'role' | 'active' | 'display_name'>>
): Promise<void> {
  await rest(`profiles?id=eq.${encodeURIComponent(id)}`, token, {
    method: 'PATCH',
    headers: { Prefer: 'return=minimal' },
    body: JSON.stringify(patch),
  });
}

async function callFunction(name: string, token: string, payload: unknown): Promise<void> {
  const response = await request(`/functions/v1/${name}`, {
    method: 'POST',
    headers: headers(token),
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    const body = await readBody(response);
    const fallback =
      response.status === 404
        ? `A função ${name} ainda não foi publicada no Supabase.`
        : `A função ${name} respondeu HTTP ${response.status}.`;
    throw new AuthError(messageFrom(body, fallback), response.status);
  }
}

export function inviteMember(
  token: string,
  payload: { email: string; display_name: string; role: Role }
): Promise<void> {
  return callFunction('invite-member', token, { ...payload, redirect_to: emailRedirectTarget() });
}

export function deleteMember(token: string, userId: string): Promise<void> {
  return callFunction('delete-member', token, { user_id: userId });
}
