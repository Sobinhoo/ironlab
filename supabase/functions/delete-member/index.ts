// Edge Function: exclusão permanente de um integrante.
// Publique COM verificação de JWT: supabase functions deploy delete-member
//
// POST {user_id}
// iron_svc_check_delete decide (técnico: só estudantes da própria equipe;
// Administração geral: qualquer conta não protegida, exceto a própria) e
// registra a auditoria. A exclusão em auth.users remove o perfil por CASCADE e
// libera a vaga.
import { dbErrorResponse, getCaller, json, preflight, serviceClient } from '../_shared/http.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (request) => {
  const early = preflight(request);
  if (early) return early;
  try {
    const caller = await getCaller(request);
    if (caller instanceof Response) return caller;

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const targetId = String(body.user_id ?? '').trim();
    if (!UUID.test(targetId)) return json({ error: 'Identificador de integrante inválido' }, 400);

    const admin = serviceClient();
    const { error } = await admin.rpc('iron_svc_check_delete', { p_actor: caller.id, p_target: targetId });
    if (error) return dbErrorResponse(error);

    const { error: deleteError } = await admin.auth.admin.deleteUser(targetId);
    if (deleteError) {
      console.error(deleteError);
      return json({ error: 'Não foi possível excluir a conta. Tente novamente.' }, 500);
    }
    return json({ ok: true });
  } catch (e) {
    console.error(e);
    return json({ error: 'Erro interno. Tente novamente em instantes.' }, 500);
  }
});
