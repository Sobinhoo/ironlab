// Edge Function: a Administração geral aprova um pedido de adesão.
// Publique COM verificação de JWT: supabase functions deploy approve-team-request
//
// POST {request_id, seat_limit, redirect_to?}
// 1. confere o JWT; 2. lê o pedido pendente; 3. convida o responsável por e-mail;
// 4. iron_svc_approve_team_request cria a equipe e o perfil de técnico — e confere
//    que quem chama é admin_geral. Se o passo 4 falhar, o convite é desfeito.
import { dbErrorResponse, getCaller, json, preflight, redirectOrigin, serviceClient } from '../_shared/http.ts';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (request) => {
  const early = preflight(request);
  if (early) return early;
  try {
    const caller = await getCaller(request);
    if (caller instanceof Response) return caller;

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const requestId = String(body.request_id ?? '');
    const seatLimit = Number(body.seat_limit);
    if (!UUID.test(requestId) || !Number.isInteger(seatLimit) || seatLimit < 0 || seatLimit > 200) {
      return json({ error: 'Dados inválidos' }, 400);
    }

    const admin = serviceClient();
    const { data: actor } = await admin.from('profiles').select('role, active').eq('id', caller.id).maybeSingle();
    if (!actor?.active || actor.role !== 'admin_geral') return json({ error: 'Sem permissão para aprovar equipes' }, 403);

    const { data: req, error: reqError } = await admin
      .from('iron_team_requests')
      .select('status, contact_email, contact_name')
      .eq('id', requestId)
      .maybeSingle();
    if (reqError) return dbErrorResponse(reqError);
    if (!req) return json({ error: 'Pedido não encontrado.' }, 404);
    if (req.status !== 'pending') return json({ error: 'Este pedido já foi analisado.' }, 409);

    const redirectTo = redirectOrigin(body.redirect_to);
    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(req.contact_email, {
      data: { display_name: req.contact_name },
      ...(redirectTo ? { redirectTo } : {}),
    });
    if (inviteError || !invited.user) {
      return json({ error: 'Não foi possível enviar o convite. Confira se o e-mail já tem uma conta.' }, 409);
    }

    const { data: teamId, error } = await admin.rpc('iron_svc_approve_team_request', {
      p_actor: caller.id,
      p_request: requestId,
      p_seat_limit: seatLimit,
      p_tecnico: invited.user.id,
    });
    if (error) {
      await admin.auth.admin.deleteUser(invited.user.id);
      return dbErrorResponse(error);
    }
    return json({ ok: true, team_id: teamId });
  } catch (e) {
    console.error(e);
    return json({ error: 'Erro interno. Tente novamente em instantes.' }, 500);
  }
});
