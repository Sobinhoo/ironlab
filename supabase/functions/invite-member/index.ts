// Edge Function: convida um integrante.
// Publique COM verificação de JWT: supabase functions deploy invite-member
//
// POST {email, display_name, role?, team_id?, redirect_to?}
// - Técnico: convida só estudantes (role 'tecnico' → 403); team_id é ignorado (sempre a própria equipe).
// - Administração geral: role 'tecnico' ou 'estudante' e team_id obrigatório.
// As regras e o limite de vagas ficam em iron_svc_add_member (equipe travada);
// se ela recusar, o usuário recém-criado é apagado.
import { dbErrorResponse, getCaller, json, preflight, redirectOrigin, serviceClient } from '../_shared/http.ts';

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (request) => {
  const early = preflight(request);
  if (early) return early;
  try {
    const caller = await getCaller(request);
    if (caller instanceof Response) return caller;

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const email = String(body.email ?? '').trim().toLowerCase();
    const displayName = String(body.display_name ?? '').trim();
    const role = body.role === 'tecnico' ? 'tecnico' : 'estudante';
    const teamId = typeof body.team_id === 'string' && UUID.test(body.team_id) ? body.team_id : null;
    if (!EMAIL.test(email) || displayName.length < 1 || displayName.length > 120) {
      return json({ error: 'Informe um e-mail válido e o nome (até 120 caracteres).' }, 400);
    }

    const admin = serviceClient();
    const { data: actor } = await admin.from('profiles').select('role, active').eq('id', caller.id).maybeSingle();
    if (!actor?.active || (actor.role !== 'tecnico' && actor.role !== 'admin_geral')) {
      return json({ error: 'Sem permissão para convidar' }, 403);
    }

    const redirectTo = redirectOrigin(body.redirect_to);
    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      data: { display_name: displayName },
      ...(redirectTo ? { redirectTo } : {}),
    });
    if (inviteError || !invited.user) {
      return json({ error: 'Não foi possível convidar. Este e-mail pode já ter uma conta.' }, 409);
    }

    const { data: team, error } = await admin.rpc('iron_svc_add_member', {
      p_actor: caller.id,
      p_user: invited.user.id,
      p_display_name: displayName,
      p_role: role,
      p_team: teamId,
    });
    if (error) {
      await admin.auth.admin.deleteUser(invited.user.id);
      return dbErrorResponse(error);
    }
    return json({ ok: true, team_id: team });
  } catch (e) {
    console.error(e);
    return json({ error: 'Erro interno. Tente novamente em instantes.' }, 500);
  }
});
