// Utilitários das Edge Functions do IRONLab (Deno).
// Segredos lidos só do ambiente da função: SUPABASE_URL, SUPABASE_ANON_KEY,
// SUPABASE_SERVICE_ROLE_KEY. Nunca em variáveis VITE_* nem no app.
import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.49.4';

export const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

/** Responde ao preflight e recusa métodos diferentes de POST. */
export function preflight(request: Request): Response | null {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return json({ error: 'Método não permitido' }, 405);
  return null;
}

function env(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Variável ${name} ausente no ambiente da função.`);
  return value;
}

export function serviceClient(): SupabaseClient {
  return createClient(env('SUPABASE_URL'), env('SUPABASE_SERVICE_ROLE_KEY'), {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

/**
 * Valida o JWT de quem chama. Devolve o id do usuário ou a resposta de erro pronta.
 * Além da sessão, aplica as regras de segurança das funções do app (conta ativa,
 * verificação em duas etapas e aparelho desconectado/não registrado) via
 * iron_session_check, com o próprio JWT de quem chama.
 */
export async function getCaller(request: Request): Promise<{ id: string } | Response> {
  const bearer = request.headers.get('Authorization') ?? '';
  if (!bearer.startsWith('Bearer ')) return json({ error: 'Não autenticado' }, 401);
  const caller = createClient(env('SUPABASE_URL'), env('SUPABASE_ANON_KEY'), {
    global: { headers: { Authorization: bearer } },
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { data, error } = await caller.auth.getUser();
  if (error || !data.user) return json({ error: 'Sessão inválida' }, 401);
  const { error: denied } = await caller.rpc('iron_session_check');
  if (denied) {
    if (denied.code === '42501') return json({ error: denied.message || 'Sem permissão', hint: denied.hint || undefined }, 403);
    return dbErrorResponse(denied);
  }
  return { id: data.user.id };
}

/** Converte erros do Postgres em respostas: 42501 → 403, P0001 → 409, demais → 500 genérico. */
export function dbErrorResponse(error: { code?: string; message?: string } | null): Response {
  if (error?.code === '42501') return json({ error: error.message || 'Sem permissão' }, 403);
  if (error?.code === 'P0001') return json({ error: error.message }, 409);
  console.error('Erro de banco', error);
  return json({ error: 'Erro interno. Tente novamente em instantes.' }, 500);
}

/** Só aceita origens http(s) como destino dos links de e-mail. */
export function redirectOrigin(value: unknown): string | undefined {
  try {
    const target = new URL(String(value ?? ''));
    return target.protocol === 'https:' || target.protocol === 'http:' ? target.origin : undefined;
  } catch {
    return undefined;
  }
}

export function clientIp(request: Request): string {
  return (
    request.headers.get('cf-connecting-ip') ??
    request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    request.headers.get('x-real-ip') ??
    ''
  );
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Mensagem neutra quando o serviço de e-mail recusa o convite (limite, SMTP, endereço inválido). */
export function inviteFailedResponse(): Response {
  return json(
    { error: 'Não foi possível enviar o convite agora. Confira o e-mail e tente de novo; se persistir, avise a Administração do IRONLab.' },
    502,
  );
}

/**
 * Desfaz um convite cuja etapa no banco falhou. Só apaga o usuário se ele não
 * tiver perfil — ou seja, se foi criado agora por esta chamada. Nunca apaga
 * uma conta existente (o convite do Supabase devolve o id de quem já existe).
 */
export async function rollbackInvite(admin: SupabaseClient, userId: string): Promise<void> {
  const { data: canDelete } = await admin.rpc('iron_svc_can_rollback_invite', { p_user: userId });
  if (canDelete === true) await admin.auth.admin.deleteUser(userId);
}

export const EMAIL_IN_USE =
  'Este e-mail já tem uma conta no IRONLab. Se for um convite pendente da sua equipe, use "Reenviar convite".';
