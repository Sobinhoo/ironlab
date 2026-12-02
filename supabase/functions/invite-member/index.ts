// Edge Function: convida um integrante ou reenvia um convite pendente.
// Publique COM verificação de JWT: supabase functions deploy invite-member
//
// POST {email, display_name, role?, team_id?, redirect_to?}  → novo convite
// POST {email, resend: true, redirect_to?}                     → reenvia convite pendente
// - Técnico: convida só estudantes (role 'tecnico' → 403); team_id é ignorado (sempre a própria equipe).
// - Administração geral: role 'tecnico' ou 'estudante' e team_id obrigatório.
// Ordem: regras no banco (iron_svc_check_invite) → e-mail ainda não usado → convite
// → iron_svc_add_member (equipe travada). Se o banco recusar no fim, só o usuário
// criado agora é apagado; contas existentes nunca são tocadas.
import {
  dbErrorResponse,
  EMAIL_IN_USE,
  getCaller,
  inviteFailedResponse,
  json,
  preflight,
  redirectOrigin,
  rollbackInvite,
  serviceClient,
} from '../_shared/http.ts';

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
    if (!EMAIL.test(email)) return json({ error: 'Informe um e-mail válido.' }, 400);
    const redirectTo = redirectOrigin(body.redirect_to);
    const options = (displayName?: string) => ({
      ...(displayName ? { data: { display_name: displayName } } : {}),
      ...(redirectTo ? { redirectTo } : {}),
    });
    const admin = serviceClient();

    if (body.resend === true) {
      const { error } = await admin.rpc('iron_svc_check_resend', { p_actor: caller.id, p_email: email });
      if (error) return dbErrorResponse(error);
      const { error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, options());
      if (inviteError) return inviteFailedResponse();
      return json({ ok: true });
    }

    const displayName = String(body.display_name ?? '').trim();
    if (displayName.length < 1 || displayName.length > 120) {
      return json({ error: 'Informe o nome (até 120 caracteres).' }, 400);
    }
    const role = body.role === 'tecnico' ? 'tecnico' : 'estudante';
    const teamId = typeof body.team_id === 'string' && UUID.test(body.team_id) ? body.team_id : null;

    // Regras (papel, equipe ativa, termos, vagas) antes de qualquer e-mail sair.
    const { error: checkError } = await admin.rpc('iron_svc_check_invite', { p_actor: caller.id, p_role: role, p_team: teamId });
    if (checkError) return dbErrorResponse(checkError);
    const { data: exists, error: existsError } = await admin.rpc('iron_svc_email_exists', { p_email: email });
    if (existsError) return dbErrorResponse(existsError);
    if (exists === true) return json({ error: EMAIL_IN_USE }, 409);

    const { data: invited, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, options(displayName));
    if (inviteError || !invited.user) return inviteFailedResponse();

    const { data: team, error } = await admin.rpc('iron_svc_add_member', {
      p_actor: caller.id,
      p_user: invited.user.id,
      p_display_name: displayName,
      p_role: role,
      p_team: teamId,
    });
    if (error) {
      await rollbackInvite(admin, invited.user.id);
      return dbErrorResponse(error);
    }
    return json({ ok: true, team_id: team });
  } catch (e) {
    console.error(e);
    return json({ error: 'Erro interno. Tente novamente em instantes.' }, 500);
  }
});
