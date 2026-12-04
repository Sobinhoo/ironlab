import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Api = typeof import('./authApi');
type TeamApi = typeof import('./teamApi');

const calls: { url: string; init: RequestInit }[] = [];
let nextResponse: () => Response;

function respond(status: number, body: unknown) {
  nextResponse = () => new Response(body === null ? null : JSON.stringify(body), { status });
}

async function load(): Promise<{ api: Api; team: TeamApi }> {
  vi.resetModules();
  vi.stubEnv('VITE_SUPABASE_URL', 'https://exemplo.supabase.co');
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'chave-publica');
  return { api: await import('./authApi'), team: await import('./teamApi') };
}

beforeEach(() => {
  calls.length = 0;
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return nextResponse();
  });
  vi.stubGlobal('window', { location: { protocol: 'https:', origin: 'https://app.ironlab.dev', hostname: 'app.ironlab.dev' } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('rpc', () => {
  it('chama POST /rest/v1/rpc/<função> com o token do usuário', async () => {
    const { api } = await load();
    respond(200, { profile: { id: 'u1' } });
    await api.rpc('iron_me', 't');
    expect(calls[0].url).toBe('https://exemplo.supabase.co/rest/v1/rpc/iron_me');
    expect(calls[0].init.method).toBe('POST');
    const headers = calls[0].init.headers as Record<string, string>;
    expect(headers.Authorization).toBe('Bearer t');
    expect(headers.apikey).toBe('chave-publica');
  });

  it('converte o código 42501 em AuthError 403 com a mensagem do servidor', async () => {
    const { api } = await load();
    respond(403, { code: '42501', message: 'Aceite os termos pendentes para continuar.' });
    const error = await api.rpc('iron_team_members', 't').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(api.AuthError);
    expect((error as InstanceType<Api['AuthError']>).status).toBe(403);
    expect((error as Error).message).toBe('Aceite os termos pendentes para continuar.');
  });

  it('repassa a mensagem de regra (P0001)', async () => {
    const { api } = await load();
    respond(400, { code: 'P0001', message: 'Já existe um pedido de vagas em análise.' });
    await expect(api.rpc('iron_request_more_seats', 't', { p_seats: 2 })).rejects.toThrow('Já existe um pedido de vagas em análise.');
  });

  it('aceita resposta vazia (função sem retorno)', async () => {
    const { api } = await load();
    nextResponse = () => new Response(null, { status: 204 });
    await expect(api.acceptTerms('t', ['a'])).resolves.toBeUndefined();
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ p_ids: ['a'] });
  });
});

describe('termos e pedido de adesão', () => {
  it('busca os termos em vigor sem token, com a chave pública', async () => {
    const { api } = await load();
    respond(200, [{ id: 'x', kind: 'uso', version: '1.0', sha256: 'a', body_md: '# Termos' }]);
    const terms = await api.fetchActiveTerms();
    expect(terms[0].kind).toBe('uso');
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe('Bearer chave-publica');
  });

  it('erros de validação do pedido viram ValidationError com os campos', async () => {
    const { api } = await load();
    respond(400, { errors: { ftcNumber: 'Informe o número oficial da equipe FTC.' } });
    const error = await api.submitTeamRequest({} as never, 'captcha').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(api.ValidationError);
    expect((error as InstanceType<Api['ValidationError']>).errors.ftcNumber).toBe('Informe o número oficial da equipe FTC.');
    expect(calls[0].url).toBe('https://exemplo.supabase.co/functions/v1/submit-team-request');
  });
});

describe('equipe', () => {
  it('convite do técnico sempre pede papel de estudante e o retorno ao app', async () => {
    const { team } = await load();
    respond(200, { ok: true });
    await team.inviteStudent('t', { email: 'a@b.dev', display_name: 'Aluno' });
    expect(calls[0].url).toBe('https://exemplo.supabase.co/functions/v1/invite-member');
    expect(JSON.parse(String(calls[0].init.body))).toEqual({
      email: 'a@b.dev',
      display_name: 'Aluno',
      role: 'estudante',
      redirect_to: 'https://app.ironlab.dev',
    });
  });
});

function queue(...responses: [number, unknown][]) {
  const pending = [...responses];
  nextResponse = () => {
    const [status, body] = pending.shift() ?? [500, { message: 'resposta extra inesperada' }];
    return new Response(body === null ? null : JSON.stringify(body), { status });
  };
}

describe('segurança da sessão', () => {
  it('recusa por aparelho desconectado vira AuthError com o motivo e avisa o app', async () => {
    const { api } = await load();
    const events: { hint: string }[] = [];
    vi.stubGlobal('window', {
      location: { protocol: 'https:', origin: 'https://app.ironlab.dev', hostname: 'app.ironlab.dev' },
      dispatchEvent: (event: CustomEvent<{ hint: string }>) => events.push(event.detail),
    });
    respond(403, { code: '42501', message: 'Este dispositivo foi desconectado da sua conta.', hint: 'device_revoked' });
    const error = await api.rpc('iron_team_members', 't').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(api.AuthError);
    expect((error as InstanceType<Api['AuthError']>).hint).toBe('device_revoked');
    expect(events).toEqual([{ hint: 'device_revoked', message: 'Este dispositivo foi desconectado da sua conta.' }]);
  });

  it('sem motivo de segurança, nenhum aviso é emitido', async () => {
    const { api } = await load();
    const dispatch = vi.fn();
    vi.stubGlobal('window', { location: { protocol: 'https:', origin: 'x', hostname: 'x' }, dispatchEvent: dispatch });
    respond(403, { code: '42501', message: 'Sem permissão.' });
    await api.rpc('iron_admin_list_teams', 't').catch(() => undefined);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('sair encerra só a sessão deste aparelho por padrão', async () => {
    const { api } = await load();
    nextResponse = () => new Response(null, { status: 204 });
    await expect(api.signOutRemote('t')).resolves.toBe(true);
    await api.signOutRemote('t', 'others');
    expect(calls.map((c) => c.url)).toEqual([
      'https://exemplo.supabase.co/auth/v1/logout?scope=local',
      'https://exemplo.supabase.co/auth/v1/logout?scope=others',
    ]);
  });

  it('getUser devolve os autenticadores da conta', async () => {
    const { api } = await load();
    respond(200, {
      id: 'u1',
      email: 'a@b.dev',
      factors: [
        { id: 'f1', factor_type: 'totp', status: 'verified' },
        { id: 'f2', factor_type: 'totp', status: 'unverified' },
        { lixo: true },
      ],
    });
    const user = await api.getUser('t');
    expect(user.factors.map((f) => f.id)).toEqual(['f1', 'f2']);
    expect(api.verifiedTotpFactors(user).map((f) => f.id)).toEqual(['f1']);
    expect(api.needsMfaCode({ profile: {} as never, team: null, pending_terms: [], security: { mfa: true, aal: 'aal1' } })).toBe(true);
    expect(api.needsMfaCode({ profile: {} as never, team: null, pending_terms: [], security: { mfa: true, aal: 'aal2' } })).toBe(false);
  });
});

describe('verificação em duas etapas', () => {
  it('cadastro remove tentativas não confirmadas e devolve o QR code como imagem', async () => {
    const { api } = await load();
    queue(
      [200, { id: 'velho' }],
      [200, { id: 'novo', type: 'totp', totp: { qr_code: '<svg xmlns="http://www.w3.org/2000/svg"></svg>', secret: 'ABCD', uri: 'otpauth://totp/x' } }]
    );
    const enrollment = await api.enrollTotp('t', {
      id: 'u1',
      factors: [
        { id: 'velho', factor_type: 'totp', status: 'unverified' },
        { id: 'ok', factor_type: 'totp', status: 'verified' },
      ],
    });
    expect(calls[0].url).toBe('https://exemplo.supabase.co/auth/v1/factors/velho');
    expect(calls[0].init.method).toBe('DELETE');
    expect(calls[1].url).toBe('https://exemplo.supabase.co/auth/v1/factors');
    expect(JSON.parse(String(calls[1].init.body))).toMatchObject({ factor_type: 'totp', issuer: 'IRONLab' });
    expect(enrollment.factorId).toBe('novo');
    expect(enrollment.secret).toBe('ABCD');
    expect(enrollment.qrImage.startsWith('data:image/svg+xml;charset=utf-8,%3Csvg')).toBe(true);
    expect(api.qrImageSource('data:image/png;base64,AAA')).toBe('data:image/png;base64,AAA');
  });

  it('confirmar o código cria o desafio, verifica e devolve a sessão nova', async () => {
    const { api } = await load();
    queue(
      [200, { id: 'desafio-1', type: 'totp', expires_at: 1 }],
      [200, { access_token: 'a2', refresh_token: 'r2', expires_in: 3600, user: { id: 'u1', email: 'a@b.dev' } }]
    );
    const session = await api.verifyTotp('t', 'f1', '123 456');
    expect(calls[0].url).toBe('https://exemplo.supabase.co/auth/v1/factors/f1/challenge');
    expect(calls[1].url).toBe('https://exemplo.supabase.co/auth/v1/factors/f1/verify');
    expect(JSON.parse(String(calls[1].init.body))).toEqual({ challenge_id: 'desafio-1', code: '123456' });
    expect(session).toMatchObject({ access_token: 'a2', refresh_token: 'r2', user: { id: 'u1' } });
  });

  it('código errado vira mensagem em português com o código do erro', async () => {
    const { api } = await load();
    queue([200, { id: 'desafio-1' }], [422, { code: 422, error_code: 'mfa_verification_failed', msg: 'Invalid TOTP code entered' }]);
    const error = await api.verifyTotp('t', 'f1', '000000').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(api.AuthError);
    expect((error as InstanceType<Api['AuthError']>).code).toBe('mfa_verification_failed');
    expect((error as Error).message).toMatch(/^Código incorreto/);
  });

  it('desativar exige sessão confirmada (aal2): a mensagem explica', async () => {
    const { api } = await load();
    respond(403, { code: 403, error_code: 'insufficient_aal', msg: 'AAL2 required to unenroll verified factor' });
    await expect(api.unenrollFactor('t', 'f1')).rejects.toThrow('Confirme o código da verificação em duas etapas para continuar.');
  });
});
