// Supabase Edge Function: exclusão permanente de um integrante.
// Publique com verificação de JWT habilitada:
//   supabase functions deploy delete-member
// Segredos do ambiente da função (nunca em variáveis VITE_ nem no app):
//   SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY
//
// Regras (o banco continua sendo a autoridade final):
// - quem chama precisa de perfil ativo com função owner ou admin;
// - ninguém exclui a própria conta nem o proprietário;
// - somente o proprietário exclui administradores;
// - a exclusão em auth.users remove o perfil por CASCADE (migração
//   20261023_fix_profile_guard_auth_deletion.sql);
// - um registro em audit_logs guarda o estado anterior do perfil.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return json({ error: 'Método não permitido' }, 405);
  try {
    const url = Deno.env.get('SUPABASE_URL')!;
    const anon = Deno.env.get('SUPABASE_ANON_KEY')!;
    const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

    const bearer = request.headers.get('Authorization') || '';
    if (!bearer.startsWith('Bearer ')) return json({ error: 'Não autenticado' }, 401);
    const caller = createClient(url, anon, { global: { headers: { Authorization: bearer } } });
    const {
      data: { user },
      error: authError,
    } = await caller.auth.getUser();
    if (authError || !user) return json({ error: 'Sessão inválida' }, 401);

    const admin = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: actor, error: actorError } = await admin
      .from('profiles')
      .select('role,active')
      .eq('id', user.id)
      .single();
    if (actorError || !actor?.active || !['owner', 'admin'].includes(actor.role)) {
      return json({ error: 'Sem permissão para excluir integrantes' }, 403);
    }

    const body = await request.json().catch(() => ({}));
    const targetId = String(body.user_id || '').trim();
    if (!UUID.test(targetId)) return json({ error: 'Identificador de integrante inválido' }, 400);
    if (targetId === user.id) return json({ error: 'Você não pode excluir a própria conta' }, 403);

    const { data: target, error: targetError } = await admin
      .from('profiles')
      .select('id,display_name,role,active,created_at')
      .eq('id', targetId)
      .maybeSingle();
    if (targetError) return json({ error: targetError.message }, 500);
    if (!target) return json({ error: 'Integrante não encontrado' }, 404);
    if (target.role === 'owner') return json({ error: 'O proprietário não pode ser excluído' }, 403);
    if (target.role === 'admin' && actor.role !== 'owner') {
      return json({ error: 'Somente o proprietário pode excluir administradores' }, 403);
    }

    const { error: deleteError } = await admin.auth.admin.deleteUser(targetId);
    if (deleteError) return json({ error: deleteError.message }, 400);

    // target_id não tem chave estrangeira: o registro sobrevive à exclusão.
    await admin.from('audit_logs').insert({
      actor_id: user.id,
      target_id: targetId,
      action: 'profile.delete',
      before_state: target,
    });

    return json({ ok: true });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : 'Erro interno' }, 500);
  }
});
