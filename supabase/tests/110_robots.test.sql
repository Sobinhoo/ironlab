-- Robôs da equipe e edição em tempo real (projeto 2).
begin;
select plan(24);

update public.iron_terms_versions set active = false;
insert into public.iron_terms_versions (kind, version, body_md, sha256, active) values
  ('uso', 'rt1', 'uso', encode(extensions.digest('uso', 'sha256'), 'hex'), true),
  ('privacidade', 'rt1', 'priv', encode(extensions.digest('priv', 'sha256'), 'hex'), true),
  ('responsabilidade_tecnico', 'rt1', 'resp', encode(extensions.digest('resp', 'sha256'), 'hex'), true);

select tests.create_user('rt-tec-a@teste.dev') as teca \gset
select tests.create_user('rt-est-a@teste.dev') as esta \gset
select tests.create_user('rt-tec-b@teste.dev') as tecb \gset
insert into public.iron_teams (name, ftc_number, institution, city, seat_limit) values ('RT A', 98101, 'E', 'C', 5) returning id as ta \gset
insert into public.iron_teams (name, ftc_number, institution, city, seat_limit) values ('RT B', 98102, 'E', 'C', 5) returning id as tb \gset
insert into public.profiles (id, display_name, role, active, team_id) values
  (:'teca', 'Técnico A', 'tecnico', true, :'ta'),
  (:'esta', 'Estudante A', 'estudante', true, :'ta'),
  (:'tecb', 'Técnico B', 'tecnico', true, :'tb');
insert into public.iron_terms_acceptances (user_id, terms_version_id)
select p.id, v.id from public.profiles p cross join public.iron_terms_versions v
where v.active and p.id in (:'teca', :'esta', :'tecb') and v.kind = any (public.iron_required_kinds(p.role));

-- Criar e listar.
select tests.as_user(:'esta');
select is((public.iron_robot_create('robot-a1', 'Robô A', jsonb_build_object(
  'meta:robot', jsonb_build_object('name', 'Robô A'),
  'node:n1', jsonb_build_object('id', 'n1', 'type', 'motor', 'position', jsonb_build_object('x', 0, 'y', 0),
                                'data', jsonb_build_object('name', 'frontLeft', 'port', 0)))) ->> 'seq')::int, 1,
  'estudante cria robô da equipe (seq 1)');
select is((select count(*)::int from public.iron_robots_list()), 1, 'lista da equipe A');
select throws_ok($$select public.iron_robot_create('robot-a1', 'De novo', '{}')$$, 'P0001', 'Este robô já está na equipe.', 'id repetido na mesma equipe');
select throws_ok($$select public.iron_robot_create('robô inválido', 'X', '{}')$$, 'P0001', null, 'id em formato inválido');

-- Outra equipe não vê nem mexe.
select tests.as_user(:'tecb');
select is((select count(*)::int from public.iron_robots_list()), 0, 'equipe B não vê o robô da A');
select throws_ok($$select public.iron_robot_pull('robot-a1', 0)$$, '42501', null, 'outra equipe não lê');
select throws_ok($$select public.iron_robot_push('robot-a1', '[]')$$, '42501', null, 'outra equipe não grava');
select throws_ok($$select public.iron_robot_create('robot-a1', 'Roubo', '{}')$$, '42501', 'Este robô pertence a outra equipe.', 'não toma id de outra equipe');
select is(public.iron_can_access_robot_topic('robot:robot-a1'), false, 'canal: outra equipe recusada');

-- Gravação com mesclagem.
select tests.as_user(:'teca');
select is((public.iron_robot_push('robot-a1', '[{"kind":"node","id":"n1","op":"patch","patch":{"position":{"x":50}}}]') ->> 'seq')::int, 2,
  'push incrementa seq');
select lives_ok($$select public.iron_robot_push('robot-a1', '[{"kind":"node","id":"n1","op":"patch","patch":{"data":{"name":"leftFront"}}}]')$$,
  'segunda edição em outro campo');
select is((select e -> 'data' from jsonb_array_elements(public.iron_robot_pull('robot-a1', 0) -> 'entities') e where e ->> 'id' = 'n1'),
  '{"id": "n1", "data": {"name": "leftFront", "port": 0}, "type": "motor", "position": {"x": 50, "y": 0}}'::jsonb,
  'campos diferentes se combinam (merge patch)');
select is(jsonb_array_length(public.iron_robot_pull('robot-a1', 2) -> 'entities'), 1, 'pull traz só o que mudou depois de N');
select is(public.iron_can_access_robot_topic('robot:robot-a1'), true, 'canal: membro da equipe aceito');
select is(public.iron_can_access_robot_topic('outra:robot-a1'), false, 'canal: tópico desconhecido recusado');

-- Exclusão vence.
select lives_ok($$select public.iron_robot_push('robot-a1', '[{"kind":"node","id":"n1","op":"delete"}]')$$, 'apaga o nó');
select lives_ok($$select public.iron_robot_push('robot-a1', '[{"kind":"node","id":"n1","op":"patch","patch":{"position":{"x":1}}}]')$$, 'edição atrasada não lança erro');
select is((select count(*)::int from jsonb_array_elements(public.iron_robot_pull('robot-a1', 0) -> 'entities') e where e ->> 'id' = 'n1'), 0,
  'exclusão vence edição concorrente');
select is((select (e ->> 'deleted')::boolean from jsonb_array_elements(public.iron_robot_pull('robot-a1', 3) -> 'entities') e where e ->> 'id' = 'n1'), true,
  'pull desde N traz a marca de exclusão');
select throws_ok($$select public.iron_robot_push('robot-a1', '[{"kind":"hack","id":"x","op":"patch","patch":{}}]')$$, 'P0001', null, 'tipo de entidade inválido');
select throws_ok(format($$select public.iron_robot_push('robot-a1', jsonb_build_array(jsonb_build_object('kind','node','id','big','op','patch','patch',jsonb_build_object('blob', %L))))$$, repeat('x', 2100000)),
  'P0001', 'O robô passou do tamanho máximo (2 MB).', 'limite de tamanho');

-- Arquivar.
select tests.as_user(:'esta');
select throws_ok($$select public.iron_robot_archive('robot-a1')$$, '42501', null, 'estudante não arquiva');
select tests.as_user(:'teca');
select lives_ok($$select public.iron_robot_archive('robot-a1')$$, 'técnico arquiva');
select is((select count(*)::int from public.iron_robots_list()), 0, 'arquivado some da lista');
select tests.reset_role();

select * from finish();
rollback;
