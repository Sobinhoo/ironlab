-- Cores do mapa por equipe. O técnico escolhe e as cores valem só para a
-- própria equipe. A marca IRONLab e a identidade da IronHide ficam fora do tema:
-- o app as desenha com cores fixas.
begin;

-- Cinco cores no formato #rrggbb, nem mais nem menos.
create function public.iron_map_theme_valid(p_theme jsonb)
returns boolean language sql immutable set search_path = '' as $$
  select case
    when p_theme is null or jsonb_typeof(p_theme) <> 'object' then false
    else
      (select coalesce(array_agg(k order by k), '{}') from jsonb_object_keys(p_theme) as k)
        = array['accent', 'background', 'cable', 'card', 'grid']
      and (select bool_and(jsonb_typeof(v) = 'string' and (v #>> '{}') ~ '^#[0-9A-Fa-f]{6}$')
           from jsonb_each(p_theme) as e(k, v))
  end;
$$;

alter table public.iron_teams add column map_theme jsonb;
alter table public.iron_teams add constraint iron_teams_map_theme_valid
  check (map_theme is null or public.iron_map_theme_valid(map_theme));

create or replace function public.iron_team_json(p_team uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', t.id, 'name', t.name, 'ftc_number', t.ftc_number, 'status', t.status,
    'seat_limit', t.seat_limit,
    'seats_used', (select count(*) from public.profiles p where p.team_id = t.id and p.role = 'estudante'),
    'map_theme', t.map_theme)
  from public.iron_teams t where t.id = p_team;
$$;

-- Técnico define (ou, com null, volta ao padrão) as cores do mapa da equipe.
create function public.iron_team_set_map_theme(p_theme jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me public.profiles := public.iron_require(array['tecnico']::public.iron_role[]);
  v_theme jsonb := case when p_theme is null or jsonb_typeof(p_theme) = 'null' then null else p_theme end;
  v_before jsonb;
begin
  if v_me.team_id is null then
    raise exception 'Sem permissão para esta ação.' using errcode = '42501';
  end if;
  if v_theme is not null then
    if not public.iron_map_theme_valid(v_theme) then
      raise exception 'Cores inválidas: envie as cinco cores do mapa no formato #RRGGBB.' using errcode = 'P0001';
    end if;
    select jsonb_object_agg(k, lower(v #>> '{}')) into v_theme from jsonb_each(v_theme) as e(k, v);
  end if;

  select map_theme into v_before from public.iron_teams where id = v_me.team_id for update;
  if v_before is not distinct from v_theme then
    return public.iron_team_json(v_me.team_id);
  end if;
  update public.iron_teams set map_theme = v_theme where id = v_me.team_id;
  perform public.iron_audit(v_me.id, v_me.team_id, v_me.team_id, 'team.map_theme',
    jsonb_build_object('map_theme', v_before), jsonb_build_object('map_theme', v_theme));
  return public.iron_team_json(v_me.team_id);
end $$;

revoke all on function public.iron_map_theme_valid(jsonb) from public, anon, authenticated;
revoke all on function public.iron_team_set_map_theme(jsonb) from public, anon;
grant execute on function public.iron_team_set_map_theme(jsonb) to authenticated;

commit;
