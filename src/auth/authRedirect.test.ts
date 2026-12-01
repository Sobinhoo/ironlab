import { describe, expect, it } from 'vitest';
import { decodeJwtPayload, parseAuthRedirect } from './authRedirect';

function jwt(payload: Record<string, unknown>): string {
  const encode = (value: unknown) => {
    const bytes = new TextEncoder().encode(JSON.stringify(value));
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  return `${encode({ alg: 'HS256' })}.${encode(payload)}.assinatura`;
}

describe('parseAuthRedirect', () => {
  it('ignora URLs sem tokens', () => {
    expect(parseAuthRedirect('')).toBeNull();
    expect(parseAuthRedirect('#atalhos')).toBeNull();
  });

  it('reconhece o link de convite e monta a sessão', () => {
    const token = jwt({ sub: 'user-1', email: 'ana@equipe.org' });
    const result = parseAuthRedirect(`#access_token=${token}&expires_in=3600&refresh_token=r1&token_type=bearer&type=invite`, 1000);
    expect(result).toEqual({
      kind: 'session',
      flow: 'invite',
      session: { access_token: token, refresh_token: 'r1', expires_at: 4600, user: { id: 'user-1', email: 'ana@equipe.org' } },
    });
  });

  it('prefere expires_at quando informado e reconhece recuperação', () => {
    const token = jwt({ sub: 'user-2' });
    const result = parseAuthRedirect(`#access_token=${token}&expires_at=9999&refresh_token=r2&type=recovery`);
    expect(result).toMatchObject({ kind: 'session', flow: 'recovery', session: { expires_at: 9999, user: { id: 'user-2' } } });
  });

  it('traduz link expirado', () => {
    const result = parseAuthRedirect('#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid');
    expect(result).toMatchObject({ kind: 'error', message: expect.stringMatching(/expirou/) });
  });

  it('recusa token sem identificação do usuário', () => {
    expect(parseAuthRedirect(`#access_token=${jwt({})}&refresh_token=r`)).toMatchObject({ kind: 'error' });
  });
});

describe('decodeJwtPayload', () => {
  it('lê payload base64url com acentos', () => {
    expect(decodeJwtPayload(jwt({ name: 'João' }))).toEqual({ name: 'João' });
    expect(decodeJwtPayload('inválido')).toBeNull();
  });
});
