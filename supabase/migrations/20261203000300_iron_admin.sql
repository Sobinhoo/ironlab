-- IRONLab 0.32 — funções da Administração geral (spec §8).
-- Todas exigem admin_geral ativo (iron_require) e registram auditoria.
begin;

create table public.iron_seat_requests (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.iron_teams (id) on delete cascade,
  requested_by uuid references auth.users (id) on delete set null,
  requested_seats integer not null check (requested_seats between 1 and 200),
  note text check (length(note) <= 500),
  status public.iron_request_status not null default 'pending',
  created_at timestamptz not null default now(),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz
);
create unique index iron_one_pending_seat_request on public.iron_seat_requests (team_id) where status = 'pending';
alter table public.iron_seat_requests enable row level security;

create function public.iron_audit(
  p_actor uuid, p_target uuid, p_team uuid, p_action text, p_before jsonb default null, p_after jsonb default null
) returns void language sql volatile security definer set search_path = '' as $$
  insert into public.audit_logs (actor_id, target_id, team_id, action, before_state, after_state)
  values (p_actor, p_target, p_team, p_action, p_before, p_after);
$$;

create function public.iron_seats_used(p_team uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.profiles where team_id = p_team and role = 'estudante';
$$;

-- Pedidos pendentes (ou do status pedido): de equipe e de vagas.
create function public.iron_admin_list_requests(p_status public.iron_request_status default 'pending')
returns setof jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.iron_require(array['admin_geral']::public.iron_role[]);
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

create function public.iron_admin_reject_request(p_id uuid, p_note text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_admin public.profiles := public.iron_require(array['admin_geral']::public.iron_role[]);
  v_req public.iron_team_requests;
begin
  if length(btrim(coalesce(p_note, ''))) not between 3 and 1000 then
    raise exception 'Informe o motivo da recusa.' using errcode = 'P0001';
  end if;
  select * into v_req from public.iron_team_requests where id = p_id for update;
  if not found then raise exception 'Pedido não encontrado.' using errcode = 'P0001'; end if;
  if v_req.status <> 'pending' then raise exception 'Este pedido já foi analisado.' using errcode = 'P0001'; end if;
  update public.iron_team_requests
     set status = 'rejected', review_note = btrim(p_note), reviewed_by = v_admin.id, reviewed_at = now()
   where id = p_id;
  perform public.iron_audit(v_admin.id, p_id, null, 'team_request.reject', null,
    jsonb_build_object('ftc_number', v_req.ftc_number, 'team_name', v_req.team_name, 'note', btrim(p_note)));
end $$;

create function public.iron_admin_list_teams()
returns setof jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.iron_require(array['admin_geral']::public.iron_role[]);
  return query
    select public.iron_team_json(t.id) || jsonb_build_object(
      'city', t.city, 'institution', t.institution, 'created_at', t.created_at,
      'tecnico', (select jsonb_build_object('id', p.id, 'display_name', p.display_name)
                  from public.profiles p where p.team_id = t.id and p.role = 'tecnico' and p.active limit 1))
    from public.iron_teams t order by t.name;
end $$;

create function public.iron_admin_team_detail(p_team uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.iron_require(array['admin_geral']::public.iron_role[]);
  if not exists (select 1 from public.iron_teams where id = p_team) then
    raise exception 'Equipe não encontrada.' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'team', public.iron_team_json(p_team),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'display_name', p.display_name, 'email', u.email,
                                          'role', p.role, 'active', p.active) order by p.role, p.display_name)
      from public.profiles p join auth.users u on u.id = p.id where p.team_id = p_team), '[]'::jsonb),
    'audit', coalesce((
      select jsonb_agg(a.item) from (
        select jsonb_build_object('id', l.id, 'action', l.action, 'created_at', l.created_at,
                                  'actor', (select display_name from public.profiles where id = l.actor_id),
                                  'target', (select display_name from public.profiles where id = l.target_id),
                                  'after_state', l.after_state) as item
        from public.audit_logs l where l.team_id = p_team order by l.created_at desc limit 100) a), '[]'::jsonb));
end $$;

-- Interna: muda o limite com a linha da equipe travada.
create function public.iron_apply_seat_limit(p_actor uuid, p_team uuid, p_limit integer)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_old integer;
  v_used integer;
begin
  if p_limit is null or p_limit not between 0 and 200 then
    raise exception 'O limite de vagas deve ficar entre 0 e 200.' using errcode = 'P0001';
  end if;
  select seat_limit into v_old from public.iron_teams where id = p_team for update;
  if not found then raise exception 'Equipe não encontrada.' using errcode = 'P0001'; end if;
  v_used := public.iron_seats_used(p_team);
  if p_limit < v_used then
    raise exception 'O limite não pode ficar abaixo das vagas ocupadas (%).', v_used using errcode = 'P0001';
  end if;
  update public.iron_teams set seat_limit = p_limit where id = p_team;
  perform public.iron_audit(p_actor, p_team, p_team, 'team.seat_limit',
    jsonb_build_object('seat_limit', v_old), jsonb_build_object('seat_limit', p_limit));
end $$;

create function public.iron_admin_set_seat_limit(p_team uuid, p_limit integer)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_admin public.profiles := public.iron_require(array['admin_geral']::public.iron_role[]);
begin
  perform public.iron_apply_seat_limit(v_admin.id, p_team, p_limit);
end $$;

create function public.iron_admin_resolve_seat_request(p_id uuid, p_approve boolean, p_new_limit integer default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_admin public.profiles := public.iron_require(array['admin_geral']::public.iron_role[]);
  v_req public.iron_seat_requests;
begin
  select * into v_req from public.iron_seat_requests where id = p_id for update;
  if not found then raise exception 'Pedido não encontrado.' using errcode = 'P0001'; end if;
  if v_req.status <> 'pending' then raise exception 'Este pedido já foi analisado.' using errcode = 'P0001'; end if;
  if p_approve then
    perform public.iron_apply_seat_limit(v_admin.id, v_req.team_id, p_new_limit);
  end if;
  update public.iron_seat_requests
     set status = case when p_approve then 'approved'::public.iron_request_status else 'rejected'::public.iron_request_status end,
         reviewed_by = v_admin.id, reviewed_at = now()
   where id = p_id;
  perform public.iron_audit(v_admin.id, p_id, v_req.team_id,
    case when p_approve then 'seat_request.approve' else 'seat_request.reject' end,
    null, jsonb_build_object('requested_seats', v_req.requested_seats, 'new_limit', p_new_limit));
end $$;

create function public.iron_admin_set_team_status(p_team uuid, p_status public.iron_team_status)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_admin public.profiles := public.iron_require(array['admin_geral']::public.iron_role[]);
  v_old public.iron_team_status;
begin
  select status into v_old from public.iron_teams where id = p_team for update;
  if not found then raise exception 'Equipe não encontrada.' using errcode = 'P0001'; end if;
  update public.iron_teams set status = p_status where id = p_team;
  perform public.iron_audit(v_admin.id, p_team, p_team, 'team.status',
    jsonb_build_object('status', v_old), jsonb_build_object('status', p_status));
end $$;

-- Move uma pessoa para uma equipe (ou atribui equipe a uma conta antiga) e a ativa.
create function public.iron_admin_transfer_member(p_user uuid, p_team uuid, p_role public.iron_role)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_admin public.profiles := public.iron_require(array['admin_geral']::public.iron_role[]);
  v_target public.profiles;
  v_limit integer;
begin
  if p_role not in ('tecnico', 'estudante') then
    raise exception 'Escolha técnico ou estudante.' using errcode = 'P0001';
  end if;
  select * into v_target from public.profiles where id = p_user for update;
  if not found then raise exception 'Conta não encontrada.' using errcode = 'P0001'; end if;
  if v_target.protected or v_target.role = 'admin_geral' then
    raise exception 'Contas da Administração geral não podem ser transferidas.' using errcode = '42501';
  end if;
  select seat_limit into v_limit from public.iron_teams where id = p_team for update;
  if not found then raise exception 'Equipe não encontrada.' using errcode = 'P0001'; end if;

  if p_role = 'estudante' and not (v_target.team_id is not distinct from p_team and v_target.role = 'estudante')
     and public.iron_seats_used(p_team) >= v_limit then
    raise exception 'A equipe não tem vagas livres.' using errcode = 'P0001';
  end if;
  if p_role = 'tecnico' and exists (select 1 from public.profiles
       where team_id = p_team and role = 'tecnico' and active and id <> p_user) then
    raise exception 'Esta equipe já tem um técnico ativo. Suspenda-o antes de nomear outro.' using errcode = 'P0001';
  end if;

  update public.profiles set team_id = p_team, role = p_role, active = true where id = p_user;
  perform public.iron_audit(v_admin.id, p_user, p_team, 'profile.transfer',
    jsonb_build_object('team_id', v_target.team_id, 'role', v_target.role, 'active', v_target.active),
    jsonb_build_object('team_id', p_team, 'role', p_role, 'active', true));
end $$;

create function public.iron_admin_set_profile_active(p_user uuid, p_active boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_admin public.profiles := public.iron_require(array['admin_geral']::public.iron_role[]);
  v_target public.profiles;
begin
  select * into v_target from public.profiles where id = p_user for update;
  if not found then raise exception 'Conta não encontrada.' using errcode = 'P0001'; end if;
  if v_target.protected then raise exception 'Conta protegida.' using errcode = '42501'; end if;
  if p_user = v_admin.id then
    raise exception 'Você não pode suspender a própria conta.' using errcode = 'P0001';
  end if;
  begin
    update public.profiles set active = p_active where id = p_user;
  exception
    when unique_violation then
      raise exception 'Esta equipe já tem um técnico ativo. Suspenda-o antes de reativar outro.' using errcode = 'P0001';
    when check_violation then
      raise exception 'Atribua uma equipe antes de reativar esta conta.' using errcode = 'P0001';
  end;
  perform public.iron_audit(v_admin.id, p_user, v_target.team_id, 'profile.active',
    jsonb_build_object('active', v_target.active), jsonb_build_object('active', p_active));
end $$;

create function public.iron_admin_publish_terms(p_kind public.iron_terms_kind, p_version text, p_body text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  v_admin public.profiles := public.iron_require(array['admin_geral']::public.iron_role[]);
  v_id uuid;
begin
  if length(btrim(coalesce(p_body, ''))) < 10 then
    raise exception 'O texto do termo está vazio.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.iron_terms_versions where kind = p_kind and version = btrim(p_version)) then
    raise exception 'Já existe a versão % deste termo.', btrim(p_version) using errcode = 'P0001';
  end if;
  update public.iron_terms_versions set active = false where kind = p_kind and active;
  insert into public.iron_terms_versions (kind, version, body_md, sha256, active)
  values (p_kind, btrim(p_version), p_body, encode(extensions.digest(p_body, 'sha256'), 'hex'), true)
  returning id into v_id;
  perform public.iron_audit(v_admin.id, v_id, null, 'terms.publish', null,
    jsonb_build_object('kind', p_kind, 'version', btrim(p_version)));
  return v_id;
end $$;

create function public.iron_admin_list_audit(p_limit integer default 200, p_team uuid default null)
returns setof jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.iron_require(array['admin_geral']::public.iron_role[]);
  return query
    select jsonb_build_object('id', l.id, 'action', l.action, 'created_at', l.created_at,
             'actor', (select display_name from public.profiles where id = l.actor_id),
             'target_id', l.target_id,
             'target', (select display_name from public.profiles where id = l.target_id),
             'team', (select name from public.iron_teams where id = l.team_id),
             'before_state', l.before_state, 'after_state', l.after_state)
    from public.audit_logs l
    where p_team is null or l.team_id = p_team
    order by l.created_at desc, l.id desc
    limit least(greatest(coalesce(p_limit, 200), 1), 1000);
end $$;

-- Chamada pela Edge Function approve-team-request, depois do convite do técnico.
create function public.iron_svc_approve_team_request(p_actor uuid, p_request uuid, p_seat_limit integer, p_tecnico uuid)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  v_req public.iron_team_requests;
  v_team uuid;
begin
  if not exists (select 1 from public.profiles where id = p_actor and role = 'admin_geral' and active) then
    raise exception 'Sem permissão para aprovar equipes.' using errcode = '42501';
  end if;
  if p_seat_limit is null or p_seat_limit not between 0 and 200 then
    raise exception 'O limite de vagas deve ficar entre 0 e 200.' using errcode = 'P0001';
  end if;
  select * into v_req from public.iron_team_requests where id = p_request for update;
  if not found then raise exception 'Pedido não encontrado.' using errcode = 'P0001'; end if;
  if v_req.status <> 'pending' then raise exception 'Este pedido já foi analisado.' using errcode = 'P0001'; end if;
  if exists (select 1 from public.profiles where id = p_tecnico) then
    raise exception 'O e-mail do responsável já tem uma conta no IRONLab.' using errcode = 'P0001';
  end if;

  begin
    insert into public.iron_teams (name, ftc_number, institution, city, seat_limit, approved_by)
    values (v_req.team_name, v_req.ftc_number, v_req.institution, v_req.city, p_seat_limit, p_actor)
    returning id into v_team;
  exception when unique_violation then
    raise exception 'Já existe uma equipe com o número FTC %.', v_req.ftc_number using errcode = 'P0001';
  end;

  insert into public.profiles (id, display_name, role, active, team_id)
  values (p_tecnico, v_req.contact_name, 'tecnico', true, v_team);

  update public.iron_team_requests
     set status = 'approved', reviewed_by = p_actor, reviewed_at = now(), approved_team_id = v_team
   where id = p_request;
  perform public.iron_audit(p_actor, p_tecnico, v_team, 'team.approve', null,
    jsonb_build_object('request_id', p_request, 'ftc_number', v_req.ftc_number, 'seat_limit', p_seat_limit));
  return v_team;
end $$;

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
revoke execute on function public.iron_svc_approve_team_request(uuid, uuid, integer, uuid) from public, anon, authenticated;
grant execute on function public.iron_svc_approve_team_request(uuid, uuid, integer, uuid) to service_role;

commit;
