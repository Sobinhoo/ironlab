-- Papéis, equipes e fechamento das tabelas (Task 2).
begin;
select plan(15);

-- Conversão dos papéis antigos (função pura usada pela migração).
select results_eq(
  $$select role::text, active, protected from public.iron_map_legacy_role('owner')$$,
  $$values ('admin_geral', true, true)$$,
  'legacy_owner_becomes_protected_admin');
select results_eq(
  $$select role::text, active, protected from public.iron_map_legacy_role('admin')$$,
  $$values ('admin_geral', true, false)$$,
  'legacy_admin_becomes_admin_geral');
select results_eq(
  $$select role::text, active, protected from unnest(array['member','mentor','viewer']) r, lateral public.iron_map_legacy_role(r) m$$,
  $$values ('estudante', false, false), ('estudante', false, false), ('estudante', false, false)$$,
  'legacy_member_inactive_without_team');

select enum_has_labels('public', 'iron_role', array['admin_geral', 'tecnico', 'estudante'], 'papéis novos');
select hasnt_function('public', 'is_staff', 'is_staff removida');
select hasnt_function('public', 'profile_guard', 'profile_guard removida');
select hasnt_table('public', 'iron_projects', 'tabelas da nuvem antiga removidas');

-- Dados de apoio.
select tests.create_user('tec1@teste.dev') as tec1 \gset
select tests.create_user('tec2@teste.dev') as tec2 \gset
select tests.create_user('sem-equipe@teste.dev') as sem \gset
insert into public.iron_teams (name, ftc_number, institution, city, seat_limit)
values ('Equipe Teste', 99001, 'Escola Teste', 'Cidade', 5) returning id as team \gset

select throws_ok(
  format($$insert into public.profiles (id, display_name, role, active) values (%L, 'Técnico sem equipe', 'tecnico', true)$$, :'sem'),
  '23514', null, 'role_team_check: técnico ativo sem equipe é recusado');

select lives_ok(
  format($$insert into public.profiles (id, display_name, role, active) values (%L, 'Conta antiga', 'estudante', false)$$, :'sem'),
  'conta legada inativa sem equipe é aceita');

insert into public.profiles (id, display_name, role, active, team_id) values (:'tec1', 'Técnico 1', 'tecnico', true, :'team');
select throws_ok(
  format($$insert into public.profiles (id, display_name, role, active, team_id) values (%L, 'Técnico 2', 'tecnico', true, %L)$$, :'tec2', :'team'),
  '23505', null, 'one_active_tecnico_per_team');

select throws_ok(
  format($$insert into public.profiles (id, display_name, role, active, team_id) values (%L, 'Admin com equipe', 'admin_geral', true, %L)$$, :'tec2', :'team'),
  '23514', null, 'admin_geral não pode ter equipe');

-- Tabelas fechadas para o app.
select tests.as_user(:'tec1');
select throws_ok('select * from public.profiles', '42501', null, 'tables_closed: profiles (authenticated)');
select throws_ok('select * from public.iron_teams', '42501', null, 'tables_closed: iron_teams (authenticated)');
select throws_ok('select * from public.audit_logs', '42501', null, 'tables_closed: audit_logs (authenticated)');
select tests.as_anon();
select throws_ok('select * from public.profiles', '42501', null, 'tables_closed: profiles (anon)');
select tests.reset_role();

select * from finish();
rollback;
