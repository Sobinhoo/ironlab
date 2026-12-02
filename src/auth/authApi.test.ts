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
