-- IRONLab 0.32 — correções da revisão final.
-- 1. Funções fechadas por padrão (o EXECUTE global para PUBLIC deixava helpers internos abertos).
-- 2. Convites nunca apagam contas existentes; checagem antes de enviar o e-mail; reenvio.
-- 3. Provas de aceite e registros de acesso sobrevivem à exclusão da conta.
-- 4. Convites pendentes visíveis e expiração em 7 dias; leituras da Administração auditadas.
begin;

-- ---------- 3. Provas que sobrevivem à exclusão da conta ----------
alter table public.iron_terms_acceptances drop constraint iron_terms_acceptances_user_id_fkey;
alter table public.iron_terms_acceptances add column email text;
update public.iron_terms_acceptances a set email = u.email from auth.users u where u.id = a.user_id;
alter table public.iron_access_log drop constraint iron_access_log_user_id_fkey;

create or replace function public.iron_accept_terms(p_ids uuid[])
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_profile public.profiles;
begin
  v_profile := public.iron_require(null, true);
  if p_ids is null or cardinality(p_ids) = 0 or exists (
       select unnest(p_ids) except select id from public.iron_pending_terms(v_profile.id)) then
    raise exception 'Termo inválido ou não exigido para o seu papel.' using errcode = 'P0001';
  end if;
  insert into public.iron_terms_acceptances (user_id, terms_version_id, email)
  select v_profile.id, unnest(p_ids), (select u.email from auth.users u where u.id = v_profile.id)
  on conflict do nothing;
  insert into public.audit_logs (actor_id, target_id, team_id, action, after_state)
  values (v_profile.id, v_profile.id, v_profile.team_id, 'terms.accept', jsonb_build_object('terms', p_ids));
end $$;

-- ---------- 2. Convites ----------
create function public.iron_svc_email_exists(p_email text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.users where lower(email) = lower(btrim(p_email)));
$$;

-- Só se desfaz um convite cujo usuário ainda não tem perfil (criado agora pela própria chamada).
create function public.iron_svc_can_rollback_invite(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles where id = p_user);
$$;

-- Mesmas regras do convite, sem gravar nada: roda ANTES de enviar o e-mail.
create function public.iron_svc_check_invite(p_actor uuid, p_role public.iron_role, p_team uuid default null)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare
  v_actor public.profiles := public.iron_svc_actor(p_actor);
  v_team uuid;
  v_limit integer;
  v_status public.iron_team_status;
begin
  if v_actor.role = 'tecnico' then
    if p_role <> 'estudante' then
      raise exception 'Técnicos só convidam estudantes.' using errcode = '42501';
    end if;
    v_team := v_actor.team_id;
  elsif v_actor.role = 'admin_geral' then
    if p_team is null then raise exception 'Escolha a equipe.' using errcode = 'P0001'; end if;
    if p_role not in ('tecnico', 'estudante') then
      raise exception 'Escolha técnico ou estudante.' using errcode = 'P0001';
    end if;
    v_team := p_team;
  else
    raise exception 'Sem permissão para convidar.' using errcode = '42501';
  end if;
  select seat_limit, status into v_limit, v_status from public.iron_teams where id = v_team;
  if not found then raise exception 'Equipe não encontrada.' using errcode = 'P0001'; end if;
  if v_status = 'suspended' then raise exception 'O acesso da equipe está suspenso.' using errcode = '42501'; end if;
  if p_role = 'estudante' and public.iron_seats_used(v_team) >= v_limit then
    raise exception 'Sua equipe não tem vagas livres.' using errcode = 'P0001';
  end if;
  if p_role = 'tecnico' and exists (select 1 from public.profiles where team_id = v_team and role = 'tecnico' and active) then
    raise exception 'Esta equipe já tem um técnico ativo. Suspenda-o antes de nomear outro.' using errcode = 'P0001';
  end if;
  return v_team;
end $$;

-- Convite definitivo: repete a checagem com a equipe travada e cria o perfil.
create or replace function public.iron_svc_add_member(
  p_actor uuid, p_user uuid, p_display_name text, p_role public.iron_role, p_team uuid default null
) returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  v_team uuid := public.iron_svc_check_invite(p_actor, p_role, p_team);
  v_limit integer;
begin
  if length(btrim(coalesce(p_display_name, ''))) not between 1 and 120 then
    raise exception 'Informe o nome (até 120 caracteres).' using errcode = 'P0001';
  end if;
  -- Trava a equipe: convites simultâneos esperam aqui e recontam as vagas.
  select seat_limit into v_limit from public.iron_teams where id = v_team for update;
  if p_role = 'estudante' and public.iron_seats_used(v_team) >= v_limit then
    raise exception 'Sua equipe não tem vagas livres.' using errcode = 'P0001';
  end if;
  if p_role = 'tecnico' and exists (select 1 from public.profiles where team_id = v_team and role = 'tecnico' and active) then
    raise exception 'Esta equipe já tem um técnico ativo. Suspenda-o antes de nomear outro.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.profiles where id = p_user) then
    raise exception 'Este e-mail já tem uma conta no IRONLab.' using errcode = 'P0001';
  end if;
  insert into public.profiles (id, display_name, role, active, team_id)
  values (p_user, btrim(p_display_name), p_role, true, v_team);
  perform public.iron_audit(p_actor, p_user, v_team, 'profile.invite', null,
    jsonb_build_object('role', p_role, 'display_name', btrim(p_display_name)));
  return v_team;
end $$;

-- Reenvio do convite para quem ainda não entrou (o link anterior pode ter expirado).
create function public.iron_svc_check_resend(p_actor uuid, p_email text)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare
  v_actor public.profiles := public.iron_svc_actor(p_actor);
  v_user auth.users;
  v_target public.profiles;
begin
  select * into v_user from auth.users where lower(email) = lower(btrim(p_email));
  if not found then raise exception 'Convite não encontrado.' using errcode = 'P0001'; end if;
  select * into v_target from public.profiles where id = v_user.id;
  if not found then raise exception 'Convite não encontrado.' using errcode = 'P0001'; end if;
  if v_actor.role = 'tecnico' then
    if v_target.role <> 'estudante' or v_target.team_id is distinct from v_actor.team_id then
      raise exception 'Sem permissão para esta ação.' using errcode = '42501';
    end if;
  elsif v_actor.role <> 'admin_geral' or v_target.role = 'admin_geral' then
    raise exception 'Sem permissão para esta ação.' using errcode = '42501';
  end if;
  if v_user.last_sign_in_at is not null then
    raise exception 'Esta pessoa já entrou no IRONLab; não há convite pendente.' using errcode = 'P0001';
  end if;
  return v_user.id;
end $$;

-- E-mail registrado na exclusão (a prova de aceite guarda o id e o e-mail).
create or replace function public.iron_svc_check_delete(p_actor uuid, p_target uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_actor public.profiles := public.iron_svc_actor(p_actor);
  v_target public.profiles;
begin
  select * into v_target from public.profiles where id = p_target;
  if not found then raise exception 'Conta não encontrada.' using errcode = 'P0001'; end if;
  if p_target = p_actor then raise exception 'Você não pode excluir a própria conta.' using errcode = '42501'; end if;
  if v_target.protected then raise exception 'Conta protegida.' using errcode = '42501'; end if;
  if v_actor.role = 'tecnico' then
    if v_target.role <> 'estudante' or v_target.team_id is distinct from v_actor.team_id then
      raise exception 'Sem permissão para excluir esta conta.' using errcode = '42501';
    end if;
  elsif v_actor.role <> 'admin_geral' then
    raise exception 'Sem permissão para excluir contas.' using errcode = '42501';
  end if;
  perform public.iron_audit(v_actor.id, p_target, v_target.team_id, 'profile.delete',
    jsonb_build_object('display_name', v_target.display_name, 'role', v_target.role, 'team_id', v_target.team_id,
                       'email', (select email from auth.users where id = p_target)), null);
end $$;

-- ---------- 4. Convites pendentes visíveis ----------
create or replace function public.iron_team_members()
returns setof jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_me public.profiles := public.iron_require(array['tecnico', 'estudante']::public.iron_role[]);
begin
  return query
    select jsonb_build_object('id', p.id, 'display_name', p.display_name, 'role', p.role, 'active', p.active,
                              'pending', u.last_sign_in_at is null)
           || case when v_me.role = 'tecnico' then jsonb_build_object('email', u.email) else '{}'::jsonb end
    from public.profiles p join auth.users u on u.id = p.id
    where p.team_id = v_me.team_id
    order by p.role, p.display_name;
end $$;

-- Limpeza diária: também remove convites não aceitos em 7 dias (libera a vaga).
create or replace function public.iron_purge_expired()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_access integer;
  v_requests integer;
  v_invites integer;
begin
  delete from public.iron_access_log where at < now() - interval '6 months';
  get diagnostics v_access = row_count;
  delete from public.iron_team_requests
   where status = 'rejected' and reviewed_at < now() - interval '12 months';
  get diagnostics v_requests = row_count;

  create temp table iron_expired on commit drop as
    select p.id, p.team_id, p.display_name, p.role, u.email
    from public.profiles p join auth.users u on u.id = p.id
    where p.role <> 'admin_geral' and not p.protected
      and u.last_sign_in_at is null and u.created_at < now() - interval '7 days';
  insert into public.audit_logs (actor_id, target_id, team_id, action, before_state)
  select null, id, team_id, 'profile.invite_expired',
         jsonb_build_object('display_name', display_name, 'role', role, 'email', email)
  from iron_expired;
  delete from auth.users where id in (select id from iron_expired);
  get diagnostics v_invites = row_count;
  drop table iron_expired;

  return jsonb_build_object('access_log', v_access, 'rejected_requests', v_requests, 'expired_invites', v_invites);
end $$;

-- ---------- Leituras da Administração auditadas ----------
create or replace function public.iron_admin_team_detail(p_team uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_admin public.profiles := public.iron_require(array['admin_geral']::public.iron_role[]);
begin
  if not exists (select 1 from public.iron_teams where id = p_team) then
    raise exception 'Equipe não encontrada.' using errcode = 'P0001';
  end if;
  perform public.iron_audit(v_admin.id, p_team, p_team, 'admin.view_team');
  return jsonb_build_object(
    'team', public.iron_team_json(p_team),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'display_name', p.display_name, 'email', u.email,
                                          'role', p.role, 'active', p.active, 'pending', u.last_sign_in_at is null)
                       order by p.role, p.display_name)
      from public.profiles p join auth.users u on u.id = p.id where p.team_id = p_team), '[]'::jsonb),
    'audit', coalesce((
      select jsonb_agg(a.item) from (
        select jsonb_build_object('id', l.id, 'action', l.action, 'created_at', l.created_at,
                                  'actor', (select display_name from public.profiles where id = l.actor_id),
                                  'target', (select display_name from public.profiles where id = l.target_id),
                                  'after_state', l.after_state) as item
        from public.audit_logs l where l.team_id = p_team order by l.created_at desc limit 100) a), '[]'::jsonb));
end $$;

create or replace function public.iron_admin_list_requests(p_status public.iron_request_status default 'pending')
returns setof jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_admin public.profiles := public.iron_require(array['admin_geral']::public.iron_role[]);
begin
  perform public.iron_audit(v_admin.id, null, null, 'admin.view_requests', null, jsonb_build_object('status', p_status));
  return query
    select x.item from (
      select r.created_at, (to_jsonb(r) - 'ip_hash') || jsonb_build_object('kind', 'team') as item
      from public.iron_team_requests r where r.status = p_status
      union all
      select s.created_at, to_jsonb(s) || jsonb_build_object(
        'kind', 'seats', 'team', public.iron_team_json(s.team_id),
        'requested_by_name', (select p.display_name from public.profiles p where p.id = s.requested_by))
      from public.iron_seat_requests s where s.status = p_status
    ) x order by x.created_at;
end $$;

create or replace function public.iron_admin_list_unassigned()
returns setof jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v_admin public.profiles := public.iron_require(array['admin_geral']::public.iron_role[]);
begin
  perform public.iron_audit(v_admin.id, null, null, 'admin.view_unassigned');
  return query
    select jsonb_build_object('id', p.id, 'display_name', p.display_name, 'email', u.email,
                              'role', p.role, 'active', p.active, 'created_at', p.created_at)
    from public.profiles p join auth.users u on u.id = p.id
    where p.team_id is null and p.role <> 'admin_geral'
    order by p.display_name;
end $$;

-- ---------- 1. Funções fechadas por padrão ----------
-- O EXECUTE para PUBLIC é um padrão global do PostgreSQL; revogá-lo por schema não basta.
alter default privileges for role postgres revoke execute on functions from public;
revoke execute on all functions in schema public from public, anon, authenticated;

grant execute on function public.iron_active_terms() to anon, authenticated;
grant execute on function public.iron_me() to authenticated;
grant execute on function public.iron_accept_terms(uuid[]) to authenticated;
grant execute on function public.iron_team_members() to authenticated;
grant execute on function public.iron_set_student_active(uuid, boolean) to authenticated;
grant execute on function public.iron_request_more_seats(integer, text) to authenticated;
grant execute on function public.iron_admin_list_requests(public.iron_request_status) to authenticated;
grant execute on function public.iron_admin_reject_request(uuid, text) to authenticated;
grant execute on function public.iron_admin_list_teams() to authenticated;
grant execute on function public.iron_admin_team_detail(uuid) to authenticated;
grant execute on function public.iron_admin_set_seat_limit(uuid, integer) to authenticated;
grant execute on function public.iron_admin_resolve_seat_request(uuid, boolean, integer) to authenticated;
grant execute on function public.iron_admin_set_team_status(uuid, public.iron_team_status) to authenticated;
grant execute on function public.iron_admin_transfer_member(uuid, uuid, public.iron_role) to authenticated;
grant execute on function public.iron_admin_set_profile_active(uuid, boolean) to authenticated;
grant execute on function public.iron_admin_publish_terms(public.iron_terms_kind, text, text) to authenticated;
grant execute on function public.iron_admin_list_audit(integer, uuid) to authenticated;
grant execute on function public.iron_admin_list_unassigned() to authenticated;

grant execute on function public.iron_svc_email_exists(text) to service_role;
grant execute on function public.iron_svc_can_rollback_invite(uuid) to service_role;
grant execute on function public.iron_svc_check_invite(uuid, public.iron_role, uuid) to service_role;
grant execute on function public.iron_svc_check_resend(uuid, text) to service_role;
grant execute on function public.iron_svc_add_member(uuid, uuid, text, public.iron_role, uuid) to service_role;
grant execute on function public.iron_svc_check_delete(uuid, uuid) to service_role;
grant execute on function public.iron_svc_approve_team_request(uuid, uuid, integer, uuid) to service_role;
grant execute on function public.iron_svc_submit_team_request(jsonb, text) to service_role;
grant execute on function public.iron_purge_expired() to service_role;

commit;
