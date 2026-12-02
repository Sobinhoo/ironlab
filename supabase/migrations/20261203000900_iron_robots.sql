-- IRONLab 0.33 — robôs da equipe e edição em tempo real sem conflitos.
-- Spec: docs/superpowers/specs/2026-12-02-edicao-tempo-real-design.md
-- O robô é guardado como entidades (meta, node, edge, actuator, record). As mudanças
-- chegam como merge patch JSON (RFC 7386) por entidade; a exclusão vence edições
-- concorrentes; cada gravação incrementa o seq do robô e é publicada no canal
-- privado robot:<id> (Realtime Broadcast), autorizado por política no banco.
begin;

create table public.iron_robots (
  id text primary key check (id ~ '^[A-Za-z0-9_-]{1,100}$'),
  team_id uuid not null references public.iron_teams (id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  seq bigint not null default 0,
  archived boolean not null default false,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);
create index iron_robots_team_idx on public.iron_robots (team_id) where not archived;
alter table public.iron_robots enable row level security;

create table public.iron_robot_entities (
  robot_id text not null references public.iron_robots (id) on delete cascade,
  kind text not null check (kind in ('meta', 'node', 'edge', 'actuator', 'record')),
  entity_id text not null check (length(entity_id) between 1 and 200),
  data jsonb check (data is null or jsonb_typeof(data) = 'object'),
  deleted boolean not null default false,
  rev bigint not null,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (robot_id, kind, entity_id)
);
create index iron_robot_entities_rev_idx on public.iron_robot_entities (robot_id, rev);
alter table public.iron_robot_entities enable row level security;

-- RFC 7386: aplica p_patch sobre p_target.
create function public.iron_jsonb_merge_patch(p_target jsonb, p_patch jsonb)
returns jsonb language plpgsql immutable set search_path = '' as $$
declare
  v_result jsonb;
  v_key text;
  v_value jsonb;
begin
  if p_patch is null or jsonb_typeof(p_patch) <> 'object' then return p_patch; end if;
  v_result := case when jsonb_typeof(p_target) = 'object' then p_target else '{}'::jsonb end;
  for v_key, v_value in select * from jsonb_each(p_patch) loop
    if jsonb_typeof(v_value) = 'null' then
      v_result := v_result - v_key;
    else
      v_result := jsonb_set(v_result, array[v_key], public.iron_jsonb_merge_patch(v_result -> v_key, v_value), true);
    end if;
  end loop;
  return v_result;
end $$;

-- Interna: robô da equipe de quem chama (sem revelar se existe em outra equipe).
create function public.iron_robot_for_member(p_robot text, p_roles public.iron_role[] default array['tecnico', 'estudante']::public.iron_role[])
returns public.iron_robots language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.profiles := public.iron_require(p_roles);
  v_robot public.iron_robots;
begin
  select * into v_robot from public.iron_robots where id = p_robot;
  if not found or v_robot.team_id is distinct from v_me.team_id then
    raise exception 'Robô não encontrado nesta equipe.' using errcode = '42501';
  end if;
  return v_robot;
end $$;

create function public.iron_robots_list()
returns setof jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_me public.profiles := public.iron_require(array['tecnico', 'estudante']::public.iron_role[]);
begin
  return query
    select jsonb_build_object('id', r.id, 'name', r.name, 'seq', r.seq, 'updated_at', r.updated_at,
                              'updated_by_name', (select display_name from public.profiles where id = r.updated_by))
    from public.iron_robots r
    where r.team_id = v_me.team_id and not r.archived
    order by r.updated_at desc;
end $$;

create function public.iron_robot_create(p_id text, p_name text, p_entities jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me public.profiles := public.iron_require(array['tecnico', 'estudante']::public.iron_role[]);
  v_existing public.iron_robots;
  v_key text;
  v_value jsonb;
  v_kind text;
begin
  if p_id is null or p_id !~ '^[A-Za-z0-9_-]{1,100}$' then
    raise exception 'Identificador de robô inválido.' using errcode = 'P0001';
  end if;
  if length(btrim(coalesce(p_name, ''))) not between 1 and 120 then
    raise exception 'Informe o nome do robô (até 120 caracteres).' using errcode = 'P0001';
  end if;
  select * into v_existing from public.iron_robots where id = p_id;
  if found and v_existing.team_id is distinct from v_me.team_id then
    raise exception 'Este robô pertence a outra equipe.' using errcode = '42501';
  elsif found then
    raise exception 'Este robô já está na equipe.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.iron_robots where team_id = v_me.team_id and not archived) >= 50 then
    raise exception 'A equipe chegou ao limite de 50 robôs. Arquive os que não usa mais.' using errcode = 'P0001';
  end if;
  if p_entities is null or jsonb_typeof(p_entities) <> 'object' then
    raise exception 'Conteúdo do robô inválido.' using errcode = 'P0001';
  end if;
  if octet_length(p_entities::text) > 2097152 then
    raise exception 'O robô passou do tamanho máximo (2 MB).' using errcode = 'P0001';
  end if;

  insert into public.iron_robots (id, team_id, name, seq, created_by, updated_by)
  values (p_id, v_me.team_id, btrim(p_name), 1, v_me.id, v_me.id);
  for v_key, v_value in select * from jsonb_each(p_entities) loop
    v_kind := split_part(v_key, ':', 1);
    if v_kind not in ('meta', 'node', 'edge', 'actuator', 'record') or jsonb_typeof(v_value) <> 'object'
       or length(substr(v_key, length(v_kind) + 2)) not between 1 and 200 then
      raise exception 'Entidade inválida: %.', left(v_key, 60) using errcode = 'P0001';
    end if;
    insert into public.iron_robot_entities (robot_id, kind, entity_id, data, rev, updated_by)
    values (p_id, v_kind, substr(v_key, length(v_kind) + 2), v_value, 1, v_me.id);
  end loop;
  perform public.iron_audit(v_me.id, null, v_me.team_id, 'robot.create', null, jsonb_build_object('robot', p_id, 'name', btrim(p_name)));
  return jsonb_build_object('seq', 1);
end $$;

create function public.iron_robot_pull(p_robot text, p_since bigint default 0)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare v_robot public.iron_robots := public.iron_robot_for_member(p_robot);
begin
  return jsonb_build_object(
    'seq', v_robot.seq,
    'name', v_robot.name,
    'archived', v_robot.archived,
    'entities', coalesce((
      select jsonb_agg(jsonb_build_object('kind', e.kind, 'id', e.entity_id, 'data', e.data, 'deleted', e.deleted, 'rev', e.rev)
                       order by e.rev, e.kind, e.entity_id)
      from public.iron_robot_entities e
      where e.robot_id = p_robot and e.rev > coalesce(p_since, 0) and (coalesce(p_since, 0) > 0 or not e.deleted)), '[]'::jsonb));
end $$;

create function public.iron_robot_push(p_robot text, p_ops jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_robot public.iron_robots := public.iron_robot_for_member(p_robot);
  v_me uuid := auth.uid();
  v_seq bigint;
  v_op jsonb;
  v_kind text;
  v_id text;
  v_current public.iron_robot_entities;
  v_changed jsonb;
begin
  if p_ops is null or jsonb_typeof(p_ops) <> 'array' or jsonb_array_length(p_ops) > 500 then
    raise exception 'Lote de alterações inválido (até 500 por vez).' using errcode = 'P0001';
  end if;
  -- Trava o robô: gravações concorrentes entram em fila e recebem seq distintos.
  select * into v_robot from public.iron_robots where id = p_robot for update;
  if v_robot.archived then raise exception 'Este robô foi arquivado.' using errcode = 'P0001'; end if;
  if jsonb_array_length(p_ops) = 0 then
    return jsonb_build_object('seq', v_robot.seq, 'entities', '[]'::jsonb);
  end if;
  v_seq := v_robot.seq + 1;

  for v_op in select * from jsonb_array_elements(p_ops) loop
    v_kind := v_op ->> 'kind';
    v_id := v_op ->> 'id';
    if v_kind is null or v_kind not in ('meta', 'node', 'edge', 'actuator', 'record')
       or v_id is null or length(v_id) not between 1 and 200
       or coalesce(v_op ->> 'op', '') not in ('patch', 'delete')
       or (v_op ->> 'op' = 'patch' and jsonb_typeof(v_op -> 'patch') <> 'object') then
      raise exception 'Operação inválida.' using errcode = 'P0001';
    end if;
    select * into v_current from public.iron_robot_entities
     where robot_id = p_robot and kind = v_kind and entity_id = v_id for update;
    if v_op ->> 'op' = 'delete' then
      if found and not v_current.deleted then
        update public.iron_robot_entities set deleted = true, data = null, rev = v_seq, updated_by = v_me, updated_at = now()
         where robot_id = p_robot and kind = v_kind and entity_id = v_id;
      end if;
    elsif found and v_current.deleted then
      continue; -- a exclusão vence edições concorrentes
    elsif found then
      update public.iron_robot_entities
         set data = public.iron_jsonb_merge_patch(data, v_op -> 'patch'), rev = v_seq, updated_by = v_me, updated_at = now()
       where robot_id = p_robot and kind = v_kind and entity_id = v_id;
    else
      insert into public.iron_robot_entities (robot_id, kind, entity_id, data, rev, updated_by)
      values (p_robot, v_kind, v_id, public.iron_jsonb_merge_patch('{}'::jsonb, v_op -> 'patch'), v_seq, v_me);
    end if;
  end loop;

  if (select coalesce(sum(octet_length(data::text)), 0) from public.iron_robot_entities where robot_id = p_robot and not deleted) > 2097152 then
    raise exception 'O robô passou do tamanho máximo (2 MB).' using errcode = 'P0001';
  end if;

  update public.iron_robots
     set seq = v_seq, updated_by = v_me, updated_at = now(),
         name = coalesce(nullif(btrim((select data ->> 'name' from public.iron_robot_entities
                                       where robot_id = p_robot and kind = 'meta' and entity_id = 'robot' and not deleted)), ''), name)
   where id = p_robot;

  select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'id', entity_id, 'data', data, 'deleted', deleted, 'rev', rev)), '[]'::jsonb)
    into v_changed
    from public.iron_robot_entities where robot_id = p_robot and rev = v_seq;

  perform realtime.send(jsonb_build_object('seq', v_seq, 'by', v_me, 'entities', v_changed), 'changes', 'robot:' || p_robot, true);
  return jsonb_build_object('seq', v_seq, 'entities', v_changed);
end $$;

create function public.iron_robot_archive(p_robot text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_robot public.iron_robots := public.iron_robot_for_member(p_robot, array['tecnico']::public.iron_role[]);
begin
  update public.iron_robots set archived = true, updated_by = auth.uid(), updated_at = now() where id = p_robot;
  perform public.iron_audit(auth.uid(), null, v_robot.team_id, 'robot.archive', null, jsonb_build_object('robot', p_robot, 'name', v_robot.name));
end $$;

-- Canal privado robot:<id>: só membros ativos da equipe do robô.
create function public.iron_can_access_robot_topic(p_topic text)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare v_me public.profiles;
begin
  if p_topic is null or p_topic not like 'robot:%' then return false; end if;
  begin
    v_me := public.iron_require(array['tecnico', 'estudante']::public.iron_role[]);
  exception when others then
    return false;
  end;
  return exists (select 1 from public.iron_robots r
                 where r.id = substr(p_topic, 7) and r.team_id = v_me.team_id and not r.archived);
end $$;

create policy iron_robot_channel_read on realtime.messages for select to authenticated
  using (extension in ('broadcast', 'presence') and public.iron_can_access_robot_topic((select realtime.topic())));
create policy iron_robot_channel_presence on realtime.messages for insert to authenticated
  with check (extension = 'presence' and public.iron_can_access_robot_topic((select realtime.topic())));

revoke execute on function public.iron_jsonb_merge_patch(jsonb, jsonb) from public, anon, authenticated;
revoke execute on function public.iron_robot_for_member(text, public.iron_role[]) from public, anon, authenticated;
grant execute on function public.iron_robots_list() to authenticated;
grant execute on function public.iron_robot_create(text, text, jsonb) to authenticated;
grant execute on function public.iron_robot_pull(text, bigint) to authenticated;
grant execute on function public.iron_robot_push(text, jsonb) to authenticated;
grant execute on function public.iron_robot_archive(text) to authenticated;
grant execute on function public.iron_can_access_robot_topic(text) to authenticated;

commit;
