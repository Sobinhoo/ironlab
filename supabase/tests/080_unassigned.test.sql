-- Contas sem equipe para o painel da Administração geral (Task 14).
begin;
select plan(3);
select tests.create_user('adm-u@teste.dev') as adm \gset
select tests.create_user('antiga-u@teste.dev') as antiga \gset
select tests.create_user('tec-u@teste.dev') as tec \gset
insert into public.iron_teams (name, ftc_number, institution, city, seat_limit)
values ('Equipe U', 99801, 'Escola', 'Cidade', 2) returning id as team \gset
insert into public.profiles (id, display_name, role, active, team_id) values
  (:'adm', 'Admin U', 'admin_geral', true, null),
  (:'antiga', 'Conta antiga U', 'estudante', false, null),
  (:'tec', 'Técnico U', 'tecnico', true, :'team');

select tests.as_user(:'adm');
select results_eq(
  format($$select u ->> 'display_name', u ->> 'email' from public.iron_admin_list_unassigned() u where u ->> 'id' = %L$$, :'antiga'),
  $$values ('Conta antiga U', 'antiga-u@teste.dev')$$, 'lista contas sem equipe com e-mail');
select is((select count(*)::int from public.iron_admin_list_unassigned() u where u ->> 'id' in (:'adm', :'tec')), 0,
  'não lista admins nem quem tem equipe');
select tests.as_user(:'tec');
select throws_ok('select * from public.iron_admin_list_unassigned()', '42501', null, 'só a Administração geral');
select tests.reset_role();
select * from finish();
rollback;
