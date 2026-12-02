// Edge Function: a Administração geral aprova um pedido de adesão.
// Publique COM verificação de JWT: supabase functions deploy approve-team-request
//
// POST {request_id, seat_limit, redirect_to?}
// 1. confere o JWT; 2. lê o pedido pendente; 3. convida o responsável por e-mail;
// 4. iron_svc_approve_team_request cria a equipe e o perfil de técnico — e confere
//    que quem chama é admin_geral. E-mail já cadastrado → 409, sem convite. Se o
//    passo 4 falhar, só o usuário criado agora é apagado.
import {
  dbErrorResponse,
  getCaller,
  inviteFailedResponse,
  json,
  preflight,
  redirectOrigin,
  rollbackInvite,
  serviceClient,
} from '../_shared/http.ts';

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

    // Nunca reaproveita uma conta existente (por exemplo, o mesmo responsável em dois pedidos).
    const { data: exists, error: existsError } = await admin.rpc('iron_svc_email_exists', { p_email: req.contact_email });
    if (existsError) return dbErrorResponse(existsError);
    if (exists === true) {
      return json({ error: 'O e-mail do responsável já tem uma conta no IRONLab. Recuse este pedido e oriente o uso de outro e-mail, ou transfira a conta existente.' }, 409);
    }

    const redirectTo = redirectOrigin(body.redirect_to);
    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(req.contact_email, {
      data: { display_name: req.contact_name },
      ...(redirectTo ? { redirectTo } : {}),
    });
    if (inviteError || !invited.user) return inviteFailedResponse();

    const { data: teamId, error } = await admin.rpc('iron_svc_approve_team_request', {
      p_actor: caller.id,
      p_request: requestId,
      p_seat_limit: seatLimit,
      p_tecnico: invited.user.id,
    });
    if (error) {
      await rollbackInvite(admin, invited.user.id);
      return dbErrorResponse(error);
    }
    return json({ ok: true, team_id: teamId });
  } catch (e) {
    console.error(e);
    return json({ error: 'Erro interno. Tente novamente em instantes.' }, 500);
  }
});
