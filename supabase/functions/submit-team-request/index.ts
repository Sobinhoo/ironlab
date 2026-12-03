// Edge Function pública: recebe o pedido de adesão de uma equipe.
// Publique SEM verificação de JWT (é usada antes de haver conta):
//   supabase functions deploy submit-team-request --no-verify-jwt
// Segredos: TURNSTILE_SECRET (obrigatório: chave secreta do widget do Cloudflare
// Turnstile) e IP_HASH_SALT (opcional: sem ele, o sal do hash do IP é a chave de
// serviço do projeto, que também nunca sai do servidor).
//
// Respostas: 200 {ok:true} sempre que o pedido é válido — inclusive quando é
// ignorado por repetição ou abuso, para não revelar se um e-mail já existe;
// 400 {errors} em validação; 403 se o captcha falhar; 503 se o servidor estiver
// sem TURNSTILE_SECRET (configuração incompleta, não culpa de quem preencheu).
import { clientIp, dbErrorResponse, json, preflight, serviceClient, sha256Hex } from '../_shared/http.ts';
import { toDbPayload, validateTeamRequest } from '../_shared/teamRequest.ts';

// TURNSTILE_VERIFY_URL só existe para testes locais sem acesso à Cloudflare.
const VERIFY_URL = Deno.env.get('TURNSTILE_VERIFY_URL') ?? 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

type Captcha = 'ok' | 'recusado' | 'sem-configuracao';

async function checkCaptcha(token: string, ip: string): Promise<Captcha> {
  const secret = Deno.env.get('TURNSTILE_SECRET');
  if (!secret) {
    console.error('TURNSTILE_SECRET ausente: configure em Edge Functions → Secrets.');
    return 'sem-configuracao';
  }
  if (!token) return 'recusado';
  const form = new FormData();
  form.append('secret', secret);
  form.append('response', token);
  if (ip) form.append('remoteip', ip);
  try {
    const response = await fetch(VERIFY_URL, { method: 'POST', body: form });
    const result = (await response.json()) as { success?: boolean; hostname?: string; 'error-codes'?: string[] };
    if (result.success === true) return 'ok';
    // Só códigos técnicos e o domínio do formulário: nada do que a pessoa digitou.
    console.warn('Turnstile recusou o token', { codigos: result['error-codes'] ?? [], dominio: result.hostname ?? null });
    return 'recusado';
  } catch (error) {
    console.error('Falha ao consultar o Turnstile', error);
    return 'recusado';
  }
}

/** Sal do hash do IP: IP_HASH_SALT ou, na falta dele, a chave de serviço (segredo que só o servidor tem). */
function ipSalt(): string {
  return Deno.env.get('IP_HASH_SALT') || Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
}

Deno.serve(async (request) => {
  const early = preflight(request);
  if (early) return early;
  try {
    const body = (await request.json().catch(() => ({}))) as { request?: unknown; captchaToken?: unknown };
    const ip = clientIp(request);
    const captcha = await checkCaptcha(String(body.captchaToken ?? ''), ip);
    if (captcha === 'sem-configuracao') {
      return json(
        {
          error:
            'O IRONLab ainda não está pronto para receber pedidos: falta configurar a verificação anti-robô no servidor. Avise a Administração do IRONLab.',
        },
        503
      );
    }
    if (captcha === 'recusado') {
      return json({ error: 'Não foi possível confirmar que você não é um robô. Tente novamente.' }, 403);
    }
    const validation = validateTeamRequest(body.request);
    if (!validation.ok) return json({ errors: validation.errors }, 400);

    const ipHash = await sha256Hex(`${ip}|${ipSalt()}`);
    const { error } = await serviceClient().rpc('iron_svc_submit_team_request', {
      p: toDbPayload(validation.value),
      p_ip_hash: ipHash,
    });
    if (error) return dbErrorResponse(error);
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ error: 'Erro interno. Tente novamente em instantes.' }, 500);
  }
});
