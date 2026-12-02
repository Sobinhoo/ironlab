-- IRONLab 0.32 — funções da equipe (técnico e estudantes) e reserva atômica de vagas.
begin;

-- Membros da própria equipe. E-mails só para o técnico.
create function public.iron_team_members()
returns setof jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_me public.profiles := public.iron_require(array['tecnico', 'estudante']::public.iron_role[]);
begin
  return query
    select jsonb_build_object('id', p.id, 'display_name', p.display_name, 'role', p.role, 'active', p.active)
           || case when v_me.role = 'tecnico' then jsonb_build_object('email', u.email) else '{}'::jsonb end
    from public.profiles p join auth.users u on u.id = p.id
    where p.team_id = v_me.team_id
    order by p.role, p.display_name;
end $$;

create function public.iron_set_student_active(p_user uuid, p_active boolean)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me public.profiles := public.iron_require(array['tecnico']::public.iron_role[]);
  v_target public.profiles;
begin
  select * into v_target from public.profiles where id = p_user for update;
  if not found or v_target.team_id is distinct from v_me.team_id or v_target.role <> 'estudante' then
    raise exception 'Sem permissão para esta ação.' using errcode = '42501';
  end if;
  update public.profiles set active = p_active where id = p_user;
  perform public.iron_audit(v_me.id, p_user, v_me.team_id, 'profile.active',
    jsonb_build_object('active', v_target.active), jsonb_build_object('active', p_active));
end $$;

create function public.iron_request_more_seats(p_seats integer, p_note text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me public.profiles := public.iron_require(array['tecnico']::public.iron_role[]);
  v_id uuid;
begin
  if p_seats is null or p_seats not between 1 and 200 then
    raise exception 'Peça de 1 a 200 vagas.' using errcode = 'P0001';
  end if;
  begin
    insert into public.iron_seat_requests (team_id, requested_by, requested_seats, note)
    values (v_me.team_id, v_me.id, p_seats, nullif(left(btrim(coalesce(p_note, '')), 500), ''))
    returning id into v_id;
  exception when unique_violation then
    raise exception 'Já existe um pedido de vagas em análise.' using errcode = 'P0001';
  end;
  perform public.iron_audit(v_me.id, v_id, v_me.team_id, 'seat_request.create', null,
    jsonb_build_object('requested_seats', p_seats));
  return v_id;
end $$;

-- Interna: confere quem age em nome de uma Edge Function (sem auth.uid()).
create function public.iron_svc_actor(p_actor uuid)
returns public.profiles language plpgsql stable security definer set search_path = '' as $$
declare v_actor public.profiles;
begin
  select * into v_actor from public.profiles where id = p_actor;
  if not found or not v_actor.active then
    raise exception 'Sem permissão para esta ação.' using errcode = '42501';
  end if;
  if v_actor.team_id is not null and exists (
       select 1 from public.iron_teams where id = v_actor.team_id and status = 'suspended') then
    raise exception 'O acesso da sua equipe está suspenso.' using errcode = '42501';
  end if;
  if exists (select 1 from public.iron_pending_terms(p_actor)) then
    raise exception 'Aceite os termos pendentes para continuar.' using errcode = '42501';
  end if;
  return v_actor;
end $$;

-- Chamada pela Edge Function invite-member depois de criar o usuário convidado.
-- Técnico: só estudantes, sempre na própria equipe (p_team é ignorado).
-- Admin geral: técnico ou estudante, na equipe informada.
create function public.iron_svc_add_member(
  p_actor uuid, p_user uuid, p_display_name text, p_role public.iron_role, p_team uuid default null
) returns uuid language plpgsql volatile security definer set search_path = '' as $$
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

  if length(btrim(coalesce(p_display_name, ''))) not between 1 and 120 then
    raise exception 'Informe o nome (até 120 caracteres).' using errcode = 'P0001';
  end if;

  -- Trava a equipe: convites simultâneos esperam aqui e recontam as vagas.
  select seat_limit, status into v_limit, v_status from public.iron_teams where id = v_team for update;
  if not found then raise exception 'Equipe não encontrada.' using errcode = 'P0001'; end if;
  if v_status = 'suspended' then raise exception 'O acesso da equipe está suspenso.' using errcode = '42501'; end if;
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
  perform public.iron_audit(v_actor.id, p_user, v_team, 'profile.invite', null,
    jsonb_build_object('role', p_role, 'display_name', btrim(p_display_name)));
  return v_team;
end $$;

-- Chamada pela Edge Function delete-member antes de excluir a conta em auth.users.
create function public.iron_svc_check_delete(p_actor uuid, p_target uuid)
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
    jsonb_build_object('display_name', v_target.display_name, 'role', v_target.role, 'team_id', v_target.team_id), null);
end $$;

grant execute on function public.iron_team_members() to authenticated;
grant execute on function public.iron_set_student_active(uuid, boolean) to authenticated;
grant execute on function public.iron_request_more_seats(integer, text) to authenticated;
revoke execute on function public.iron_svc_add_member(uuid, uuid, text, public.iron_role, uuid) from public, anon, authenticated;
revoke execute on function public.iron_svc_check_delete(uuid, uuid) from public, anon, authenticated;
grant execute on function public.iron_svc_add_member(uuid, uuid, text, public.iron_role, uuid) to service_role;
grant execute on function public.iron_svc_check_delete(uuid, uuid) to service_role;

commit;
