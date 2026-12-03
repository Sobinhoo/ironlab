-- Relatório da Administração geral: equipes, adesões, pedidos, acessos por equipe
-- e auditoria de um período. Não traz e-mails, telefones nem IPs: o relatório
-- costuma ser impresso e repassado.
begin;

create function public.iron_admin_report(p_from timestamptz, p_to timestamptz, p_include_views boolean default false)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_admin public.profiles := public.iron_require(array['admin_geral']::public.iron_role[]);
  v_audit jsonb;
  v_audit_total bigint;
begin
  if p_from is null or p_to is null or p_to <= p_from then
    raise exception 'Período inválido: a data final precisa ser depois da inicial.' using errcode = 'P0001';
  end if;
  if p_to - p_from > interval '3 years' then
    raise exception 'O período do relatório pode ter no máximo 3 anos.' using errcode = 'P0001';
  end if;

  perform public.iron_audit(v_admin.id, null, null, 'admin.report', null,
    jsonb_build_object('from', p_from, 'to', p_to, 'include_views', coalesce(p_include_views, false)));

  select count(*) into v_audit_total
  from public.audit_logs l
  where l.created_at >= p_from and l.created_at < p_to
    and (coalesce(p_include_views, false) or l.action not like 'admin.view%');

  select coalesce(jsonb_agg(x.item order by x.created_at desc, x.id desc), '[]'::jsonb) into v_audit
  from (
    select l.id, l.created_at, jsonb_build_object(
             'id', l.id, 'action', l.action, 'created_at', l.created_at,
             'actor', (select display_name from public.profiles where id = l.actor_id),
             'target', (select display_name from public.profiles where id = l.target_id),
             'team', (select name from public.iron_teams where id = l.team_id),
             'after_state', l.after_state) as item
    from public.audit_logs l
    where l.created_at >= p_from and l.created_at < p_to
      and (coalesce(p_include_views, false) or l.action not like 'admin.view%')
    order by l.created_at desc, l.id desc
    limit 5000
  ) x;

  return jsonb_build_object(
    'generated_at', now(),
    'generated_by', v_admin.display_name,
    'from', p_from,
    'to', p_to,
    'teams', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'name', t.name, 'ftc_number', t.ftc_number, 'institution', t.institution,
        'city', t.city, 'status', t.status, 'seat_limit', t.seat_limit, 'created_at', t.created_at,
        'approved_by', (select display_name from public.profiles where id = t.approved_by),
        'tecnico', (select p.display_name from public.profiles p
                    where p.team_id = t.id and p.role = 'tecnico' and p.active limit 1),
        'students', (select count(*) from public.profiles p where p.team_id = t.id and p.role = 'estudante'),
        'students_active', (select count(*) from public.profiles p
                            where p.team_id = t.id and p.role = 'estudante' and p.active),
        'robots', (select count(*) from public.iron_robots r where r.team_id = t.id and not r.archived),
        'accesses', (select count(*) from public.iron_access_log a join public.profiles p on p.id = a.user_id
                     where p.team_id = t.id and a.at >= p_from and a.at < p_to),
        'active_users', (select count(distinct a.user_id) from public.iron_access_log a
                         join public.profiles p on p.id = a.user_id
                         where p.team_id = t.id and a.at >= p_from and a.at < p_to),
        'last_access', (select max(a.at) from public.iron_access_log a join public.profiles p on p.id = a.user_id
                        where p.team_id = t.id)
      ) order by t.created_at)
      from public.iron_teams t), '[]'::jsonb),
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'team_name', r.team_name, 'ftc_number', r.ftc_number, 'institution', r.institution,
        'city', r.city, 'state', r.state, 'contact_name', r.contact_name, 'status', r.status,
        'created_at', r.created_at, 'reviewed_at', r.reviewed_at,
        'reviewed_by', (select display_name from public.profiles where id = r.reviewed_by),
        'review_note', r.review_note
      ) order by r.created_at)
      from public.iron_team_requests r
      where (r.created_at >= p_from and r.created_at < p_to)
         or (r.reviewed_at >= p_from and r.reviewed_at < p_to)), '[]'::jsonb),
    'seat_requests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', s.id, 'team', (select name from public.iron_teams where id = s.team_id),
        'requested_seats', s.requested_seats, 'status', s.status, 'created_at', s.created_at,
        'requested_by', (select display_name from public.profiles where id = s.requested_by)
      ) order by s.created_at)
      from public.iron_seat_requests s
      where s.created_at >= p_from and s.created_at < p_to), '[]'::jsonb),
    'audit', v_audit,
    'audit_total', v_audit_total
  );
end $$;

revoke all on function public.iron_admin_report(timestamptz, timestamptz, boolean) from public, anon;
grant execute on function public.iron_admin_report(timestamptz, timestamptz, boolean) to authenticated;

commit;
