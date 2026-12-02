// Edge Function pública: recebe o pedido de adesão de uma equipe.
// Publique SEM verificação de JWT (é usada antes de haver conta):
//   supabase functions deploy submit-team-request --no-verify-jwt
// Segredos: TURNSTILE_SECRET (Cloudflare Turnstile) e IP_HASH_SALT (texto aleatório).
//
// Respostas: 200 {ok:true} sempre que o pedido é válido — inclusive quando é
// ignorado por repetição ou abuso, para não revelar se um e-mail já existe;
// 400 {errors} em validação; 403 se o captcha falhar.
import { clientIp, dbErrorResponse, json, preflight, serviceClient, sha256Hex } from '../_shared/http.ts';
import { toDbPayload, validateTeamRequest } from '../_shared/teamRequest.ts';

// TURNSTILE_VERIFY_URL só existe para testes locais sem acesso à Cloudflare.
const VERIFY_URL = Deno.env.get('TURNSTILE_VERIFY_URL') ?? 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

async function captchaOk(token: string, ip: string): Promise<boolean> {
  const secret = Deno.env.get('TURNSTILE_SECRET');
  if (!secret || !token) return false;
  const form = new FormData();
  form.append('secret', secret);
  form.append('response', token);
  if (ip) form.append('remoteip', ip);
  try {
    const response = await fetch(VERIFY_URL, { method: 'POST', body: form });
    const result = (await response.json()) as { success?: boolean };
    return result.success === true;
  } catch {
    return false;
  }
}

Deno.serve(async (request) => {
  const early = preflight(request);
  if (early) return early;
  try {
    const body = (await request.json().catch(() => ({}))) as { request?: unknown; captchaToken?: unknown };
    const ip = clientIp(request);
    if (!(await captchaOk(String(body.captchaToken ?? ''), ip))) {
      return json({ error: 'Não foi possível confirmar que você não é um robô. Tente novamente.' }, 403);
    }
    const validation = validateTeamRequest(body.request);
    if (!validation.ok) return json({ errors: validation.errors }, 400);

    const ipHash = await sha256Hex(`${ip}|${Deno.env.get('IP_HASH_SALT') ?? ''}`);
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
