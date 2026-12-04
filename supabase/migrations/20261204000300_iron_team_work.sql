-- IRONLab 0.41 — trabalho em equipe.
-- 1. Tarefas: quadro da equipe (a fazer, em andamento, concluídas), com
--    responsável, prazo, prioridade e área.
-- 2. Diário de engenharia: registros datados (objetivo, o que foi feito,
--    próximos passos, participantes), com revisão do técnico.
-- 3. Trilha de aprendizagem: progresso de cada pessoa nas lições do app; o
--    técnico acompanha a equipe.
-- As tabelas são fechadas: tudo passa pelas funções abaixo, que conferem conta,
-- equipe, papel, verificação em duas etapas e aparelho (iron_require).
begin;

-- ---------- Tarefas ----------
create table public.iron_tasks (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.iron_teams (id) on delete cascade,
  title text not null check (length(title) between 1 and 120),
  details text not null default '' check (length(details) <= 2000),
  status text not null default 'todo' check (status in ('todo', 'doing', 'done')),
  priority text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  area text not null default 'geral'
    check (area in ('geral', 'mecanica', 'eletrica', 'programacao', 'estrategia', 'divulgacao', 'documentacao')),
  assignee_id uuid references public.profiles (id) on delete set null,
  due_on date,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  done_at timestamptz,
  check ((status = 'done') = (done_at is not null))
);
create index iron_tasks_team_idx on public.iron_tasks (team_id, status);
alter table public.iron_tasks enable row level security;

-- ---------- Diário de engenharia ----------
create table public.iron_journal_entries (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.iron_teams (id) on delete cascade,
  entry_date date not null,
  category text not null default 'reuniao'
    check (category in ('reuniao', 'projeto', 'construcao', 'programacao', 'testes', 'competicao', 'divulgacao', 'outro')),
  title text not null check (length(title) between 1 and 120),
  goal text not null default '' check (length(goal) <= 1000),
  body text not null check (length(body) between 1 and 8000),
  next_steps text not null default '' check (length(next_steps) <= 1000),
  minutes integer check (minutes between 1 and 1440),
  participants uuid[] not null default '{}' check (cardinality(participants) <= 60),
  author_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz
);
create index iron_journal_team_idx on public.iron_journal_entries (team_id, entry_date desc);
alter table public.iron_journal_entries enable row level security;

-- ---------- Trilha de aprendizagem ----------
create table public.iron_learning_progress (
  user_id uuid not null references public.profiles (id) on delete cascade,
  lesson_id text not null check (lesson_id ~ '^[a-z0-9-]{1,40}$'),
  best_score smallint not null check (best_score between 0 and 100),
  last_score smallint not null check (last_score between 0 and 100),
  attempts integer not null default 1 check (attempts >= 1),
  -- Primeira vez com nota de aprovação (70 ou mais).
  passed_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, lesson_id)
);
alter table public.iron_learning_progress enable row level security;

revoke all on table public.iron_tasks, public.iron_journal_entries, public.iron_learning_progress
  from public, anon, authenticated;

-- ---------- Funções internas ----------
create function public.iron_member_name(p_id uuid)
returns text language sql stable security definer set search_path = '' as $$
  select p.display_name from public.profiles p where p.id = p_id;
$$;

create function public.iron_task_json(p_task public.iron_tasks)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p_task.id, 'title', p_task.title, 'details', p_task.details, 'status', p_task.status,
    'priority', p_task.priority, 'area', p_task.area,
    'assignee_id', p_task.assignee_id, 'assignee_name', public.iron_member_name(p_task.assignee_id),
    'due_on', p_task.due_on,
    'created_by', p_task.created_by, 'created_by_name', public.iron_member_name(p_task.created_by),
    'created_at', p_task.created_at,
    'updated_at', p_task.updated_at, 'updated_by_name', public.iron_member_name(p_task.updated_by),
    'done_at', p_task.done_at);
$$;

create function public.iron_journal_json(p_entry public.iron_journal_entries)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', p_entry.id, 'entry_date', p_entry.entry_date, 'category', p_entry.category, 'title', p_entry.title,
    'goal', p_entry.goal, 'body', p_entry.body, 'next_steps', p_entry.next_steps, 'minutes', p_entry.minutes,
    'participants', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.display_name) order by p.display_name)
        from public.profiles p where p.id = any (p_entry.participants)), '[]'::jsonb),
    'author_id', p_entry.author_id, 'author_name', public.iron_member_name(p_entry.author_id),
    'created_at', p_entry.created_at,
    'updated_at', p_entry.updated_at, 'updated_by_name', public.iron_member_name(p_entry.updated_by),
    'reviewed_at', p_entry.reviewed_at, 'reviewed_by_name', public.iron_member_name(p_entry.reviewed_by));
$$;

-- ---------- Tarefas: funções do app ----------
create function public.iron_tasks_list()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.profiles := public.iron_require(array['tecnico', 'estudante']::public.iron_role[]);
begin
  return coalesce((select jsonb_agg(public.iron_task_json(t) order by t.created_at)
                     from public.iron_tasks t where t.team_id = v_me.team_id), '[]'::jsonb);
end $$;

-- Cria (sem id) ou altera uma tarefa. Qualquer integrante ativo cria e altera;
-- "updated_at" enviado de volta detecta edição simultânea.
create function public.iron_task_save(p_task jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me public.profiles := public.iron_require(array['tecnico', 'estudante']::public.iron_role[]);
  v_id uuid;
  v_title text;
  v_details text;
  v_status text;
  v_priority text;
  v_area text;
  v_assignee uuid;
  v_due date;
  v_expected timestamptz;
  v_task public.iron_tasks;
begin
  if p_task is null or jsonb_typeof(p_task) <> 'object' then
    raise exception 'Dados da tarefa inválidos.' using errcode = 'P0001';
  end if;
  begin
    v_id := nullif(p_task ->> 'id', '')::uuid;
    v_assignee := nullif(p_task ->> 'assignee_id', '')::uuid;
    v_due := nullif(p_task ->> 'due_on', '')::date;
    v_expected := nullif(p_task ->> 'updated_at', '')::timestamptz;
  exception when others then
    raise exception 'Dados da tarefa inválidos.' using errcode = 'P0001';
  end;
  v_title := btrim(regexp_replace(coalesce(p_task ->> 'title', ''), '\s+', ' ', 'g'));
  v_details := btrim(coalesce(p_task ->> 'details', ''));
  v_status := coalesce(p_task ->> 'status', 'todo');
  v_priority := coalesce(p_task ->> 'priority', 'normal');
  v_area := coalesce(p_task ->> 'area', 'geral');

  if v_title = '' or length(v_title) > 120 then
    raise exception 'Informe o título da tarefa (até 120 caracteres).' using errcode = 'P0001';
  end if;
  if length(v_details) > 2000 then
    raise exception 'A descrição pode ter até 2000 caracteres.' using errcode = 'P0001';
  end if;
  if v_status not in ('todo', 'doing', 'done') or v_priority not in ('low', 'normal', 'high')
     or v_area not in ('geral', 'mecanica', 'eletrica', 'programacao', 'estrategia', 'divulgacao', 'documentacao') then
    raise exception 'Dados da tarefa inválidos.' using errcode = 'P0001';
  end if;
  if v_due is not null and (v_due < date '2015-01-01' or v_due > date '2100-12-31') then
    raise exception 'Prazo inválido.' using errcode = 'P0001';
  end if;
  if v_assignee is not null and not exists (
       select 1 from public.profiles p where p.id = v_assignee and p.team_id = v_me.team_id and p.active) then
    raise exception 'O responsável precisa ser um integrante ativo da equipe.' using errcode = 'P0001';
  end if;

  if v_id is null then
    if (select count(*) from public.iron_tasks where team_id = v_me.team_id) >= 2000 then
      raise exception 'A equipe chegou a 2000 tarefas. Exclua tarefas concluídas antigas para criar novas.'
        using errcode = 'P0001';
    end if;
    insert into public.iron_tasks (team_id, title, details, status, priority, area, assignee_id, due_on,
                                   created_by, updated_by, done_at)
    values (v_me.team_id, v_title, v_details, v_status, v_priority, v_area, v_assignee, v_due,
            v_me.id, v_me.id, case when v_status = 'done' then now() end)
    returning * into v_task;
  else
    select * into v_task from public.iron_tasks where id = v_id and team_id = v_me.team_id for update;
    if not found then
      raise exception 'Tarefa não encontrada. Ela pode ter sido excluída.' using errcode = 'P0001';
    end if;
    if v_expected is not null and v_task.updated_at <> v_expected then
      raise exception 'Outra pessoa alterou esta tarefa enquanto você editava. Abra de novo para ver a versão atual.'
        using errcode = 'P0001', hint = 'conflict';
    end if;
    update public.iron_tasks
       set title = v_title, details = v_details, status = v_status, priority = v_priority, area = v_area,
           assignee_id = v_assignee, due_on = v_due, updated_by = v_me.id, updated_at = now(),
           done_at = case when v_status = 'done' then coalesce(done_at, now()) end
     where id = v_id
    returning * into v_task;
  end if;
  return public.iron_task_json(v_task);
end $$;

-- Muda só a coluna (arrastar no quadro ou os botões de mover).
create function public.iron_task_move(p_task uuid, p_status text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me public.profiles := public.iron_require(array['tecnico', 'estudante']::public.iron_role[]);
  v_task public.iron_tasks;
begin
  if p_status is null or p_status not in ('todo', 'doing', 'done') then
    raise exception 'Coluna inválida.' using errcode = 'P0001';
  end if;
  update public.iron_tasks
     set status = p_status, updated_by = v_me.id, updated_at = now(),
         done_at = case when p_status = 'done' then coalesce(done_at, now()) end
   where id = p_task and team_id = v_me.team_id
  returning * into v_task;
  if v_task.id is null then
    raise exception 'Tarefa não encontrada. Ela pode ter sido excluída.' using errcode = 'P0001';
  end if;
  return public.iron_task_json(v_task);
end $$;

-- Exclui: quem criou a tarefa ou o técnico.
create function public.iron_task_delete(p_task uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me public.profiles := public.iron_require(array['tecnico', 'estudante']::public.iron_role[]);
  v_task public.iron_tasks;
begin
  select * into v_task from public.iron_tasks where id = p_task and team_id = v_me.team_id for update;
  if not found then
    raise exception 'Tarefa não encontrada. Ela pode ter sido excluída.' using errcode = 'P0001';
  end if;
  if v_me.role <> 'tecnico' and v_task.created_by is distinct from v_me.id then
    raise exception 'Só quem criou a tarefa ou o técnico pode excluí-la.' using errcode = '42501';
  end if;
  delete from public.iron_tasks where id = p_task;
end $$;

-- ---------- Diário de engenharia: funções do app ----------
create function public.iron_journal_list()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.profiles := public.iron_require(array['tecnico', 'estudante']::public.iron_role[]);
begin
  return coalesce((select jsonb_agg(public.iron_journal_json(e) order by e.entry_date desc, e.created_at desc)
                     from public.iron_journal_entries e where e.team_id = v_me.team_id), '[]'::jsonb);
end $$;

-- Cria (sem id) ou altera um registro. Qualquer integrante cria; altera quem
-- escreveu ou o técnico. Alteração feita por estudante desfaz a revisão.
create function public.iron_journal_save(p_entry jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me public.profiles := public.iron_require(array['tecnico', 'estudante']::public.iron_role[]);
  v_id uuid;
  v_date date;
  v_category text;
  v_title text;
  v_goal text;
  v_body text;
  v_next text;
  v_minutes integer;
  v_participants uuid[];
  v_expected timestamptz;
  v_entry public.iron_journal_entries;
begin
  if p_entry is null or jsonb_typeof(p_entry) <> 'object' then
    raise exception 'Dados do registro inválidos.' using errcode = 'P0001';
  end if;
  begin
    v_id := nullif(p_entry ->> 'id', '')::uuid;
    v_date := nullif(p_entry ->> 'entry_date', '')::date;
    v_minutes := nullif(p_entry ->> 'minutes', '')::integer;
    v_expected := nullif(p_entry ->> 'updated_at', '')::timestamptz;
    select coalesce(array_agg(distinct value::uuid), '{}') into v_participants
      from jsonb_array_elements_text(coalesce(p_entry -> 'participants', '[]'::jsonb));
  exception when others then
    raise exception 'Dados do registro inválidos.' using errcode = 'P0001';
  end;
  v_category := coalesce(p_entry ->> 'category', 'reuniao');
  v_title := btrim(regexp_replace(coalesce(p_entry ->> 'title', ''), '\s+', ' ', 'g'));
  v_goal := btrim(coalesce(p_entry ->> 'goal', ''));
  v_body := btrim(coalesce(p_entry ->> 'body', ''));
  v_next := btrim(coalesce(p_entry ->> 'next_steps', ''));

  if v_date is null or v_date < date '2015-01-01' or v_date > current_date + 2 then
    raise exception 'Informe a data do registro (não pode ser no futuro).' using errcode = 'P0001';
  end if;
  if v_category not in ('reuniao', 'projeto', 'construcao', 'programacao', 'testes', 'competicao', 'divulgacao', 'outro') then
    raise exception 'Categoria inválida.' using errcode = 'P0001';
  end if;
  if v_title = '' or length(v_title) > 120 then
    raise exception 'Informe o título (até 120 caracteres).' using errcode = 'P0001';
  end if;
  if v_body = '' or length(v_body) > 8000 then
    raise exception 'Descreva o que foi feito (até 8000 caracteres).' using errcode = 'P0001';
  end if;
  if length(v_goal) > 1000 or length(v_next) > 1000 then
    raise exception 'Objetivo e próximos passos podem ter até 1000 caracteres cada.' using errcode = 'P0001';
  end if;
  if v_minutes is not null and v_minutes not between 1 and 1440 then
    raise exception 'A duração vai de 1 minuto a 24 horas.' using errcode = 'P0001';
  end if;
  if cardinality(v_participants) > 60 or exists (
       select 1 from unnest(v_participants) as u(id)
        where not exists (select 1 from public.profiles p where p.id = u.id and p.team_id = v_me.team_id)) then
    raise exception 'Os participantes precisam ser integrantes da equipe.' using errcode = 'P0001';
  end if;

  if v_id is null then
    if (select count(*) from public.iron_journal_entries where team_id = v_me.team_id) >= 3000 then
      raise exception 'O diário da equipe chegou a 3000 registros.' using errcode = 'P0001';
    end if;
    insert into public.iron_journal_entries (team_id, entry_date, category, title, goal, body, next_steps, minutes,
                                             participants, author_id, updated_by)
    values (v_me.team_id, v_date, v_category, v_title, v_goal, v_body, v_next, v_minutes,
            v_participants, v_me.id, v_me.id)
    returning * into v_entry;
  else
    select * into v_entry from public.iron_journal_entries where id = v_id and team_id = v_me.team_id for update;
    if not found then
      raise exception 'Registro não encontrado. Ele pode ter sido excluído.' using errcode = 'P0001';
    end if;
    if v_me.role <> 'tecnico' and v_entry.author_id is distinct from v_me.id then
      raise exception 'Só quem escreveu o registro ou o técnico pode alterá-lo.' using errcode = '42501';
    end if;
    if v_expected is not null and v_entry.updated_at <> v_expected then
      raise exception 'Outra pessoa alterou este registro enquanto você editava. Abra de novo para ver a versão atual.'
        using errcode = 'P0001', hint = 'conflict';
    end if;
    update public.iron_journal_entries
       set entry_date = v_date, category = v_category, title = v_title, goal = v_goal, body = v_body,
           next_steps = v_next, minutes = v_minutes, participants = v_participants,
           updated_by = v_me.id, updated_at = now(),
           reviewed_by = case when v_me.role = 'tecnico' then reviewed_by end,
           reviewed_at = case when v_me.role = 'tecnico' then reviewed_at end
     where id = v_id
    returning * into v_entry;
  end if;
  return public.iron_journal_json(v_entry);
end $$;

create function public.iron_journal_delete(p_entry uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me public.profiles := public.iron_require(array['tecnico', 'estudante']::public.iron_role[]);
  v_entry public.iron_journal_entries;
begin
  select * into v_entry from public.iron_journal_entries where id = p_entry and team_id = v_me.team_id for update;
  if not found then
    raise exception 'Registro não encontrado. Ele pode ter sido excluído.' using errcode = 'P0001';
  end if;
  if v_me.role <> 'tecnico' and v_entry.author_id is distinct from v_me.id then
    raise exception 'Só quem escreveu o registro ou o técnico pode excluí-lo.' using errcode = '42501';
  end if;
  delete from public.iron_journal_entries where id = p_entry;
end $$;

-- O técnico marca (ou desmarca) um registro como revisado.
create function public.iron_journal_review(p_entry uuid, p_reviewed boolean)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me public.profiles := public.iron_require(array['tecnico']::public.iron_role[]);
  v_entry public.iron_journal_entries;
begin
  update public.iron_journal_entries
     set reviewed_by = case when coalesce(p_reviewed, false) then v_me.id end,
         reviewed_at = case when coalesce(p_reviewed, false) then now() end
   where id = p_entry and team_id = v_me.team_id
  returning * into v_entry;
  if v_entry.id is null then
    raise exception 'Registro não encontrado. Ele pode ter sido excluído.' using errcode = 'P0001';
  end if;
  return public.iron_journal_json(v_entry);
end $$;

-- ---------- Trilha de aprendizagem: funções do app ----------
create function public.iron_learning_progress_json(p_user uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'lesson_id', l.lesson_id, 'best_score', l.best_score, 'last_score', l.last_score,
      'attempts', l.attempts, 'passed_at', l.passed_at, 'updated_at', l.updated_at)
    order by l.lesson_id), '[]'::jsonb)
  from public.iron_learning_progress l where l.user_id = p_user;
$$;

create function public.iron_learning_mine()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.profiles := public.iron_require();
begin
  return public.iron_learning_progress_json(v_me.id);
end $$;

-- Registra uma tentativa do quiz de uma lição (nota de 0 a 100; 70 aprova).
create function public.iron_learning_record(p_lesson text, p_score integer)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me public.profiles := public.iron_require();
begin
  if p_lesson is null or p_lesson !~ '^[a-z0-9-]{1,40}$' then
    raise exception 'Lição inválida.' using errcode = 'P0001';
  end if;
  if p_score is null or p_score not between 0 and 100 then
    raise exception 'Nota inválida.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.iron_learning_progress where user_id = v_me.id) >= 200
     and not exists (select 1 from public.iron_learning_progress where user_id = v_me.id and lesson_id = p_lesson) then
    raise exception 'Limite de lições atingido.' using errcode = 'P0001';
  end if;
  insert into public.iron_learning_progress as l (user_id, lesson_id, best_score, last_score, attempts, passed_at)
  values (v_me.id, p_lesson, p_score, p_score, 1, case when p_score >= 70 then now() end)
  on conflict (user_id, lesson_id) do update
     set best_score = greatest(l.best_score, excluded.best_score),
         last_score = excluded.last_score,
         attempts = l.attempts + 1,
         passed_at = coalesce(l.passed_at, excluded.passed_at),
         updated_at = now();
  return public.iron_learning_progress_json(v_me.id);
end $$;

-- Progresso de cada integrante (só o técnico vê; estudantes veem só o próprio).
create function public.iron_learning_team()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.profiles := public.iron_require(array['tecnico']::public.iron_role[]);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
        'id', p.id, 'display_name', p.display_name, 'role', p.role, 'active', p.active,
        'progress', public.iron_learning_progress_json(p.id))
      order by p.role, p.display_name)
    from public.profiles p where p.team_id = v_me.team_id), '[]'::jsonb);
end $$;

-- ---------- Privilégios ----------
revoke all on function public.iron_member_name(uuid) from public, anon, authenticated;
revoke all on function public.iron_task_json(public.iron_tasks) from public, anon, authenticated;
revoke all on function public.iron_journal_json(public.iron_journal_entries) from public, anon, authenticated;
revoke all on function public.iron_learning_progress_json(uuid) from public, anon, authenticated;

revoke all on function public.iron_tasks_list() from public, anon;
revoke all on function public.iron_task_save(jsonb) from public, anon;
revoke all on function public.iron_task_move(uuid, text) from public, anon;
revoke all on function public.iron_task_delete(uuid) from public, anon;
revoke all on function public.iron_journal_list() from public, anon;
revoke all on function public.iron_journal_save(jsonb) from public, anon;
revoke all on function public.iron_journal_delete(uuid) from public, anon;
revoke all on function public.iron_journal_review(uuid, boolean) from public, anon;
revoke all on function public.iron_learning_mine() from public, anon;
revoke all on function public.iron_learning_record(text, integer) from public, anon;
revoke all on function public.iron_learning_team() from public, anon;

grant execute on function public.iron_tasks_list() to authenticated;
grant execute on function public.iron_task_save(jsonb) to authenticated;
grant execute on function public.iron_task_move(uuid, text) to authenticated;
grant execute on function public.iron_task_delete(uuid) to authenticated;
grant execute on function public.iron_journal_list() to authenticated;
grant execute on function public.iron_journal_save(jsonb) to authenticated;
grant execute on function public.iron_journal_delete(uuid) to authenticated;
grant execute on function public.iron_journal_review(uuid, boolean) to authenticated;
grant execute on function public.iron_learning_mine() to authenticated;
grant execute on function public.iron_learning_record(text, integer) to authenticated;
grant execute on function public.iron_learning_team() to authenticated;

commit;
