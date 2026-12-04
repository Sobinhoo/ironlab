-- Trabalho em equipe: tarefas, diário de engenharia e trilha de aprendizagem.
-- Isolamento entre equipes, papéis, validações e edição simultânea.
begin;
select plan(48);

select tests.create_user('tw-tec@teste.dev') as tec \gset
select tests.create_user('tw-est1@teste.dev') as est1 \gset
select tests.create_user('tw-est2@teste.dev') as est2 \gset
select tests.create_user('tw-tecb@teste.dev') as tecb \gset
select tests.create_user('tw-adm@teste.dev') as adm \gset
insert into public.iron_teams (name, ftc_number, institution, city, seat_limit)
values ('Equipe Trabalho', 99701, 'Escola', 'Recife', 5) returning id as team \gset
insert into public.iron_teams (name, ftc_number, institution, city, seat_limit)
values ('Equipe Vizinha', 99702, 'Escola', 'Natal', 5) returning id as teamb \gset
insert into public.profiles (id, display_name, role, active, team_id) values
  (:'tec', 'Técnica Ana', 'tecnico', true, :'team'),
  (:'est1', 'Estudante Bia', 'estudante', true, :'team'),
  (:'est2', 'Estudante Caio', 'estudante', true, :'team'),
  (:'tecb', 'Técnico Davi', 'tecnico', true, :'teamb'),
  (:'adm', 'Admin Trabalho', 'admin_geral', true, null);
insert into public.iron_terms_acceptances (user_id, terms_version_id)
select u.id, v.id from (values (:'tec'::uuid), (:'est1'::uuid), (:'est2'::uuid), (:'tecb'::uuid), (:'adm'::uuid)) as u(id)
cross join public.iron_terms_versions v where v.active
on conflict do nothing;

-- ---------- Tarefas ----------
select tests.as_user(:'est1');
select public.iron_task_save(jsonb_build_object('title', '  Trocar   o servo da garra ', 'area', 'mecanica',
  'priority', 'high', 'assignee_id', :'est2', 'due_on', '2026-12-20')) as task1 \gset
select is((:'task1'::jsonb) ->> 'title', 'Trocar o servo da garra', 'estudante cria tarefa (título normalizado)');
select is((:'task1'::jsonb) ->> 'status', 'todo', 'nova tarefa começa em "a fazer"');
select is((:'task1'::jsonb) ->> 'assignee_name', 'Estudante Caio', 'responsável da mesma equipe');
select is((:'task1'::jsonb) ->> 'created_by_name', 'Estudante Bia', 'autor registrado');
select ((:'task1'::jsonb) ->> 'id') as task1_id \gset

select throws_ok($$select public.iron_task_save('{"title": "   "}'::jsonb)$$, 'P0001', null, 'título vazio é recusado');
select throws_ok(format($$select public.iron_task_save(jsonb_build_object('title', 'X', 'assignee_id', %L))$$, :'tecb'),
  'P0001', null, 'responsável de outra equipe é recusado');
select throws_ok($$select public.iron_task_save('{"title": "X", "status": "arquivada"}'::jsonb)$$, 'P0001', null,
  'coluna inválida é recusada');
select throws_ok($$select public.iron_task_save('{"title": "X", "id": "nao-e-uuid"}'::jsonb)$$, 'P0001',
  'Dados da tarefa inválidos.', 'identificador malformado vira erro amigável');

select tests.as_user(:'est2');
select is(jsonb_array_length(public.iron_tasks_list()), 1, 'outro integrante vê o quadro da equipe');
select is(public.iron_task_move(:'task1_id', 'done') ->> 'status', 'done', 'integrante move a tarefa');
select isnt(public.iron_task_move(:'task1_id', 'done') ->> 'done_at', null, 'tarefa concluída tem data de conclusão');
select public.iron_task_move(:'task1_id', 'doing') as moved \gset
select is((:'moved'::jsonb) ->> 'done_at', null, 'voltar para "em andamento" limpa a conclusão');

select public.iron_task_save(jsonb_build_object('id', :'task1_id', 'title', 'Trocar o servo e testar',
  'status', 'doing', 'priority', 'high', 'area', 'mecanica',
  'updated_at', (:'moved'::jsonb) ->> 'updated_at')) as edited \gset
select is((:'edited'::jsonb) ->> 'updated_by_name', 'Estudante Caio', 'qualquer integrante edita a tarefa');
select is(tests.error_hint(format($$select public.iron_task_save(jsonb_build_object('id', %L, 'title', 'Versão velha',
  'updated_at', '2020-01-01T00:00:00Z'))$$, :'task1_id')), 'conflict', 'edição simultânea é detectada');
select throws_ok(format('select public.iron_task_delete(%L)', :'task1_id'), '42501', null,
  'estudante não exclui tarefa criada por outra pessoa');

select tests.as_user(:'tecb');
select is(jsonb_array_length(public.iron_tasks_list()), 0, 'outra equipe não vê as tarefas');
select throws_ok(format($$select public.iron_task_move(%L, 'done')$$, :'task1_id'), 'P0001', null,
  'outra equipe não move a tarefa');
select throws_ok(format('select public.iron_task_delete(%L)', :'task1_id'), 'P0001', null,
  'outra equipe não exclui a tarefa');

select tests.as_user(:'adm');
select throws_ok('select public.iron_tasks_list()', '42501', null, 'Administração geral não tem quadro de equipe');

select tests.as_user(:'tec');
select lives_ok(format('select public.iron_task_delete(%L)', :'task1_id'), 'técnico exclui qualquer tarefa da equipe');
select is(jsonb_array_length(public.iron_tasks_list()), 0, 'tarefa excluída sai do quadro');

-- Estudante suspenso perde o acesso.
select tests.reset_role();
update public.profiles set active = false where id = :'est2';
select tests.as_user(:'est2');
select throws_ok('select public.iron_tasks_list()', '42501', null, 'estudante suspenso não acessa o quadro');
select tests.reset_role();
update public.profiles set active = true where id = :'est2';

-- ---------- Diário de engenharia ----------
select tests.as_user(:'est1');
select public.iron_journal_save(jsonb_build_object('entry_date', current_date, 'category', 'testes',
  'title', 'Teste da garra', 'goal', 'Ver se a garra segura o elemento', 'body', 'Testamos 10 vezes; segurou 8.',
  'next_steps', 'Trocar a borracha', 'minutes', 90, 'participants', jsonb_build_array(:'est1', :'est2', :'est2'))) as entry1 \gset
select is(jsonb_array_length((:'entry1'::jsonb) -> 'participants'), 2, 'participantes sem repetição');
select is((:'entry1'::jsonb) ->> 'author_name', 'Estudante Bia', 'autor do registro');
select ((:'entry1'::jsonb) ->> 'id') as entry1_id \gset

select throws_ok(format($$select public.iron_journal_save(jsonb_build_object('entry_date', current_date, 'title', 'X',
  'body', 'Y', 'participants', jsonb_build_array(%L)))$$, :'tecb'), 'P0001', null, 'participante de outra equipe é recusado');
select throws_ok($$select public.iron_journal_save(jsonb_build_object('entry_date', current_date + 30, 'title', 'X', 'body', 'Y'))$$,
  'P0001', null, 'data no futuro é recusada');
select throws_ok($$select public.iron_journal_save(jsonb_build_object('entry_date', current_date, 'title', 'X', 'body', '  '))$$,
  'P0001', null, 'registro sem descrição é recusado');
select throws_ok($$select public.iron_journal_save(jsonb_build_object('entry_date', current_date, 'title', 'X', 'body', 'Y', 'minutes', 0))$$,
  'P0001', null, 'duração inválida é recusada');

select tests.as_user(:'est2');
select throws_ok(format($$select public.iron_journal_save(jsonb_build_object('id', %L, 'entry_date', current_date,
  'title', 'Mudado', 'body', 'Mudado'))$$, :'entry1_id'), '42501', null, 'estudante não altera registro de outra pessoa');
select throws_ok(format('select public.iron_journal_review(%L, true)', :'entry1_id'), '42501', null,
  'estudante não revisa registros');
select throws_ok(format('select public.iron_journal_delete(%L)', :'entry1_id'), '42501', null,
  'estudante não exclui registro de outra pessoa');

select tests.as_user(:'tec');
select is(public.iron_journal_review(:'entry1_id', true) ->> 'reviewed_by_name', 'Técnica Ana', 'técnico revisa o registro');
select isnt(public.iron_journal_save(jsonb_build_object('id', :'entry1_id', 'entry_date', current_date, 'category', 'testes',
  'title', 'Teste da garra (corrigido)', 'body', 'Testamos 10 vezes; segurou 8.')) ->> 'reviewed_at', null,
  'correção feita pelo técnico mantém a revisão');

select tests.as_user(:'est1');
select is(public.iron_journal_save(jsonb_build_object('id', :'entry1_id', 'entry_date', current_date, 'category', 'testes',
  'title', 'Teste da garra', 'body', 'Testamos 12 vezes; segurou 10.')) ->> 'reviewed_at', null,
  'alteração do estudante desfaz a revisão');
select is(jsonb_array_length(public.iron_journal_list()), 1, 'diário lista os registros da equipe');

select tests.as_user(:'tecb');
select is(jsonb_array_length(public.iron_journal_list()), 0, 'outra equipe não vê o diário');
select throws_ok(format('select public.iron_journal_review(%L, true)', :'entry1_id'), 'P0001', null,
  'técnico de outra equipe não revisa');

select tests.as_user(:'est1');
select lives_ok(format('select public.iron_journal_delete(%L)', :'entry1_id'), 'autor exclui o próprio registro');

-- ---------- Trilha de aprendizagem ----------
select tests.as_user(:'est1');
select is(public.iron_learning_record('hubs', 50) -> 0 ->> 'passed_at', null, 'nota abaixo de 70 não aprova');
select is((public.iron_learning_record('hubs', 100) -> 0 ->> 'attempts')::int, 2, 'tentativas são contadas');
select is(public.iron_learning_record('hubs', 40) -> 0 ->> 'best_score', '100', 'a melhor nota é mantida');
select isnt(public.iron_learning_mine() -> 0 ->> 'passed_at', null, 'a aprovação não se perde com uma nota menor');
select throws_ok($$select public.iron_learning_record('Hubs!', 80)$$, 'P0001', null, 'lição inválida é recusada');
select throws_ok($$select public.iron_learning_record('hubs', 101)$$, 'P0001', null, 'nota fora de 0 a 100 é recusada');
select throws_ok('select public.iron_learning_team()', '42501', null, 'estudante não vê o progresso da equipe');

select tests.as_user(:'tec');
select is((select jsonb_array_length(m -> 'progress') from jsonb_array_elements(public.iron_learning_team()) m
            where m ->> 'display_name' = 'Estudante Bia'), 1, 'técnico acompanha o progresso de cada integrante');

select tests.as_user(:'tecb');
select ok(not exists (select 1 from jsonb_array_elements(public.iron_learning_team()) m
                       where m ->> 'display_name' = 'Estudante Bia'), 'técnico de outra equipe não vê esse progresso');

-- ---------- Verificação em duas etapas também vale aqui ----------
select tests.reset_role();
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values (gen_random_uuid(), :'est1', 'teste', 'totp', 'verified', now(), now());
select tests.as_user(:'est1');
select is(tests.error_hint('select public.iron_tasks_list()'), 'mfa_required', 'sessão sem o código é recusada no quadro');

select * from finish();
rollback;
