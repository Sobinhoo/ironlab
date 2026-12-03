-- Relatório da Administração geral.
begin;
select plan(12);

select tests.create_user('rel-adm@teste.dev') as adm \gset
select tests.create_user('rel-tec@teste.dev') as tec \gset
select tests.create_user('rel-est@teste.dev') as est \gset
insert into public.iron_teams (name, ftc_number, institution, city, seat_limit)
values ('Equipe Relatório', 99401, 'Escola', 'Fortaleza', 3) returning id as team \gset
insert into public.profiles (id, display_name, role, active, team_id) values
  (:'adm', 'Admin Relatório', 'admin_geral', true, null),
  (:'tec', 'Técnico Relatório', 'tecnico', true, :'team'),
  (:'est', 'Estudante Relatório', 'estudante', true, :'team');
insert into public.iron_access_log (user_id, ip, user_agent, at) values
  (:'tec', '10.0.0.1', 'x', now() - interval '1 day'),
  (:'est', '10.0.0.2', 'x', now() - interval '2 days'),
  (:'est', '10.0.0.2', 'x', now() - interval '400 days');
select public.iron_audit(:'tec', :'est', :'team', 'profile.active', null, '{"active": false}');
select public.iron_audit(:'adm', null, :'team', 'admin.view_team', null, '{}');

select tests.as_user(:'tec');
select throws_ok($$select public.iron_admin_report(now() - interval '30 days', now())$$, '42501', null,
  'técnico não gera o relatório da administração');

select tests.as_user(:'adm');
select throws_ok($$select public.iron_admin_report(now(), now() - interval '1 day')$$, 'P0001', null,
  'período invertido é recusado');
select throws_ok($$select public.iron_admin_report(now() - interval '4 years', now())$$, 'P0001', null,
  'período acima de 3 anos é recusado');

create temp table rel on commit drop as
  select public.iron_admin_report(now() - interval '30 days', now() + interval '1 minute') as r;

select is((select r ->> 'generated_by' from rel), 'Admin Relatório', 'registra quem gerou');
select is(
  (select (t ->> 'accesses')::int from rel, jsonb_array_elements(r -> 'teams') t where t ->> 'name' = 'Equipe Relatório'),
  2, 'conta só os acessos do período');
select is(
  (select (t ->> 'active_users')::int from rel, jsonb_array_elements(r -> 'teams') t where t ->> 'name' = 'Equipe Relatório'),
  2, 'conta pessoas distintas que acessaram');
select is(
  (select t ->> 'tecnico' from rel, jsonb_array_elements(r -> 'teams') t where t ->> 'name' = 'Equipe Relatório'),
  'Técnico Relatório', 'mostra o técnico da equipe');
select ok(
  (select exists (select 1 from rel, jsonb_array_elements(r -> 'audit') a where a ->> 'action' = 'profile.active')),
  'auditoria do período entra no relatório');
select ok(
  (select not exists (select 1 from rel, jsonb_array_elements(r -> 'audit') a where a ->> 'action' like 'admin.view%')),
  'consultas da administração ficam de fora por padrão');
select ok(
  (select r::text not like '%10.0.0.%' and r::text not like '%@teste.dev%' from rel),
  'sem IPs nem e-mails no relatório');

select ok(
  (select exists (select 1 from jsonb_array_elements(
     public.iron_admin_report(now() - interval '30 days', now() + interval '1 minute', true) -> 'audit') a
   where a ->> 'action' like 'admin.view%')),
  'com p_include_views, as consultas aparecem');

select tests.reset_role();
select is(
  (select count(*)::int from public.audit_logs where actor_id = :'adm' and action = 'admin.report'),
  2, 'cada geração do relatório fica na auditoria');

select * from finish();
rollback;
