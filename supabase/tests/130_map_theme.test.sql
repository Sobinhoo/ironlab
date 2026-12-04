-- Cores do mapa por equipe.
begin;
select plan(14);

select tests.create_user('cor-tec@teste.dev') as tec \gset
select tests.create_user('cor-est@teste.dev') as est \gset
select tests.create_user('cor-outro@teste.dev') as outro \gset
select tests.create_user('cor-adm@teste.dev') as adm \gset
insert into public.iron_teams (name, ftc_number, institution, city, seat_limit)
values ('Equipe Cores', 99501, 'Escola', 'Fortaleza', 3) returning id as team \gset
insert into public.iron_teams (name, ftc_number, institution, city, seat_limit)
values ('Equipe Vizinha', 99502, 'Escola', 'Fortaleza', 3) returning id as team2 \gset
insert into public.profiles (id, display_name, role, active, team_id) values
  (:'tec', 'Técnico Cores', 'tecnico', true, :'team'),
  (:'est', 'Estudante Cores', 'estudante', true, :'team'),
  (:'outro', 'Técnico Vizinho', 'tecnico', true, :'team2'),
  (:'adm', 'Admin Cores', 'admin_geral', true, null);
insert into public.iron_terms_acceptances (user_id, terms_version_id)
select u.id, v.id from (values (:'tec'::uuid), (:'est'::uuid), (:'outro'::uuid)) as u(id)
cross join public.iron_terms_versions v where v.active
on conflict do nothing;

select tests.as_user(:'tec');
select is(
  public.iron_team_set_map_theme(
    '{"background":"#08111F","grid":"#14243a","cable":"#2f4a6b","card":"#0f1b2d","accent":"#3D8BFD"}'::jsonb) -> 'map_theme',
  '{"background":"#08111f","grid":"#14243a","cable":"#2f4a6b","card":"#0f1b2d","accent":"#3d8bfd"}'::jsonb,
  'técnico salva as cores da equipe (hex em minúsculas)');
select throws_ok(
  $$select public.iron_team_set_map_theme('{"background":"#08111f","grid":"#14243a","cable":"#2f4a6b","card":"#0f1b2d","accent":"azul"}')$$,
  'P0001', null, 'cor fora do formato #RRGGBB é recusada');
select throws_ok(
  $$select public.iron_team_set_map_theme('{"background":"#08111f","grid":"#14243a","cable":"#2f4a6b","card":"#0f1b2d"}')$$,
  'P0001', null, 'faltando uma cor é recusado');
select throws_ok(
  $$select public.iron_team_set_map_theme('{"background":"#08111f","grid":"#14243a","cable":"#2f4a6b","card":"#0f1b2d","accent":"#3d8bfd","logo":"#ffffff"}')$$,
  'P0001', null, 'chave extra (ex.: logo) é recusada');
select throws_ok($$select public.iron_team_set_map_theme('["#08111f"]')$$, 'P0001', null, 'lista em vez de objeto é recusada');
select throws_ok($$select public.iron_map_theme_valid('{}')$$, '42501', null,
  'validador interno não é exposto ao app');

select tests.as_user(:'est');
select is((public.iron_me() -> 'team' -> 'map_theme' ->> 'accent'), '#3d8bfd', 'estudante recebe as cores da equipe');
select throws_ok(
  $$select public.iron_team_set_map_theme('{"background":"#000000","grid":"#111111","cable":"#222222","card":"#333333","accent":"#444444"}')$$,
  '42501', null, 'estudante não altera as cores');

select tests.as_user(:'outro');
select is((public.iron_me() -> 'team' -> 'map_theme'), 'null'::jsonb, 'outra equipe continua no padrão');

select tests.as_user(:'adm');
select throws_ok(
  $$select public.iron_team_set_map_theme('{"background":"#000000","grid":"#111111","cable":"#222222","card":"#333333","accent":"#444444"}')$$,
  '42501', null, 'Administração geral não altera cores de equipe');

select tests.as_user(:'tec');
select is(public.iron_team_set_map_theme(null) -> 'map_theme', 'null'::jsonb, 'null volta ao padrão IRONLab');

select tests.reset_role();
select is(
  (select count(*)::int from public.audit_logs where team_id = :'team' and action = 'team.map_theme'),
  2, 'cada mudança de cores fica na auditoria');
select throws_ok(
  format($$update public.iron_teams set map_theme = '{"background":"red"}' where id = %L$$, :'team'),
  '23514', null, 'o banco recusa cores inválidas mesmo fora da função');
select ok(
  (select map_theme is null from public.iron_teams where id = :'team2'),
  'a equipe vizinha não foi tocada');

select * from finish();
rollback;
