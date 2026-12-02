-- Núcleo de autorização, iron_me, termos e registro de acesso (Task 3).
begin;
select plan(15);

select tests.create_user('admin@teste.dev') as adm \gset
select tests.create_user('tec@teste.dev') as tec \gset
select tests.create_user('est@teste.dev') as est \gset
select tests.create_user('inativo@teste.dev') as ina \gset
insert into public.iron_teams (name, ftc_number, institution, city, seat_limit)
values ('Equipe Núcleo', 99101, 'Escola', 'Cidade', 5) returning id as team \gset
insert into public.profiles (id, display_name, role, active, team_id) values
  (:'adm', 'Admin', 'admin_geral', true, null),
  (:'tec', 'Técnico', 'tecnico', true, :'team'),
  (:'est', 'Estudante', 'estudante', true, :'team'),
  (:'ina', 'Inativo', 'estudante', false, :'team');

-- Termos em vigor para o teste (substituem os da migração v1, se houver).
update public.iron_terms_versions set active = false;
insert into public.iron_terms_versions (kind, version, body_md, sha256, active) values
  ('uso', 't1', 'uso', encode(extensions.digest('uso', 'sha256'), 'hex'), true),
  ('privacidade', 't1', 'priv', encode(extensions.digest('priv', 'sha256'), 'hex'), true),
  ('responsabilidade_tecnico', 't1', 'resp', encode(extensions.digest('resp', 'sha256'), 'hex'), true);
select id as t_uso from public.iron_terms_versions where kind = 'uso' and active \gset
select id as t_priv from public.iron_terms_versions where kind = 'privacidade' and active \gset
select id as t_resp from public.iron_terms_versions where kind = 'responsabilidade_tecnico' and active \gset

-- iron_me
select tests.as_user(:'tec');
select is((public.iron_me() -> 'team' ->> 'seats_used')::int, 2, 'me_returns_team_and_seats: vagas usadas');
select is((public.iron_me() -> 'team' ->> 'seat_limit')::int, 5, 'me_returns_team_and_seats: limite');
select is(jsonb_array_length(public.iron_me() -> 'pending_terms'), 3, 'pending_terms_for_new_tecnico');
select tests.reset_role();
select is((select count(*)::int from public.iron_access_log where user_id = :'tec'), 3, 'me_logs_access: uma linha por chamada');

select tests.as_user(:'est');
select is(jsonb_array_length(public.iron_me() -> 'pending_terms'), 2, 'pending_terms_for_estudante');
select throws_ok(format('select public.iron_accept_terms(array[%L]::uuid[])', :'t_resp'),
  'P0001', 'Termo inválido ou não exigido para o seu papel.', 'accept_wrong_kind_rejected');
select lives_ok(format('select public.iron_accept_terms(array[%L, %L]::uuid[])', :'t_uso', :'t_priv'), 'estudante aceita os termos');
select is(jsonb_array_length(public.iron_me() -> 'pending_terms'), 0, 'accept_terms_clears_pending');

select tests.as_user(:'adm');
select is(jsonb_array_length(public.iron_me() -> 'pending_terms'), 0, 'admin_geral não tem termos a aceitar');

select tests.as_user(:'ina');
select is((public.iron_me() -> 'profile' ->> 'active')::boolean, false, 'conta inativa recebe os dados sem erro');
select tests.reset_role();

-- iron_require (interna): testada como postgres com auth.uid() definido.
select tests.set_claims(:'tec');
select throws_ok('select public.iron_require()', '42501', 'Aceite os termos pendentes para continuar.', 'pending_terms_block_rpcs');
select tests.set_claims(:'est');
select throws_ok($$select public.iron_require(array['tecnico']::public.iron_role[])$$, '42501', 'Sem permissão para esta ação.', 'require respeita o papel');
update public.iron_teams set status = 'suspended' where id = :'team';
select throws_ok('select public.iron_require()', '42501', 'O acesso da sua equipe está suspenso.', 'suspended_team_blocks_require');
select tests.reset_role();

select tests.as_anon();
select is((select count(*)::int from public.iron_active_terms()), 3, 'active_terms_visible_to_anon');
select throws_ok('select public.iron_me()', '42501', null, 'anon não chama iron_me');
select tests.reset_role();

select * from finish();
rollback;
