import type { Session } from './authApi';

/**
 * Links de convite e de recuperação de senha do Supabase voltam ao app com
 * tokens no fragmento da URL (#access_token=…&type=invite). Sem tratá-los, o
 * convidado nunca conseguiria definir a senha.
 */
export type AuthRedirect =
  | { kind: 'session'; flow: 'invite' | 'recovery' | 'other'; session: Session }
  | { kind: 'error'; message: string };

export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const part = token.split('.')[1];
  if (!part) return null;
  try {
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
    const bytes = Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

export function parseAuthRedirect(hash: string, nowSeconds = Date.now() / 1000): AuthRedirect | null {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!raw || !/(access_token|error)=/.test(raw)) return null;
  const params = new URLSearchParams(raw);

  if (params.get('error') || params.get('error_code')) {
    const code = params.get('error_code');
    const description = params.get('error_description');
    return {
      kind: 'error',
      message:
        code === 'otp_expired'
          ? 'O link expirou ou já foi usado. Peça um novo convite ou uma nova recuperação de senha.'
          : description || 'Não foi possível validar o link de acesso.',
    };
  }

  const access = params.get('access_token');
  const refresh = params.get('refresh_token');
  if (!access || !refresh) return null;

  const payload = decodeJwtPayload(access);
  const userId = typeof payload?.sub === 'string' ? payload.sub : null;
  if (!userId) return { kind: 'error', message: 'Link de acesso inválido.' };

  const expiresAt = Number(params.get('expires_at'));
  const expiresIn = Number(params.get('expires_in'));
  const type = params.get('type');
  return {
    kind: 'session',
    flow: type === 'invite' ? 'invite' : type === 'recovery' ? 'recovery' : 'other',
    session: {
      access_token: access,
      refresh_token: refresh,
      expires_at:
        Number.isFinite(expiresAt) && expiresAt > 0
          ? expiresAt
          : Math.floor(nowSeconds) + (Number.isFinite(expiresIn) && expiresIn > 0 ? expiresIn : 3600),
      user: { id: userId, ...(typeof payload?.email === 'string' ? { email: payload.email } : {}) },
    },
  };
}

let captured: AuthRedirect | null | undefined;

/** Lê o fragmento uma única vez e o remove da barra de endereços. */
export function takeInitialRedirect(): AuthRedirect | null {
  if (captured === undefined) {
    captured = parseAuthRedirect(window.location.hash);
    if (captured) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }
  return captured;
}
