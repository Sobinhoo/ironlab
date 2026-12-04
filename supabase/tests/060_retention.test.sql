-- Retenção automática (Task 8): acessos 6 meses, pedidos recusados 12 meses.
begin;
select plan(6);

delete from public.iron_access_log;
delete from public.iron_team_requests;
select tests.create_user('ret@teste.dev') as u \gset
insert into public.iron_access_log (user_id, at) values
  (:'u', now() - interval '7 months'), (:'u', now() - interval '5 months');

create function tests.req(p_status public.iron_request_status, p_age interval, p_ftc int) returns void language sql as $$
  insert into public.iron_team_requests (
    team_name, ftc_number, season, founded_year, institution, institution_type, city, state, expected_students,
    student_age_bands, contact_name, contact_email, contact_phone, contact_relation, institution_authorized,
    intended_use, terms_versions, declarations, ip_hash, status, reviewed_at, created_at)
  values ('Equipe', p_ftc, '2026-2027', 2020, 'Escola', 'escola_publica', 'Cidade', 'SP', 5, array['16_17'],
    'Fulano', p_ftc || '@teste.dev', '11999990000', 'professor', 'sim', 'Usar o IRONLab para manutenção.',
    '{}', '[]', 'ip', p_status, case when p_status = 'pending' then null else now() - p_age end, now() - p_age);
$$;
select tests.req('rejected', interval '13 months', 1);
select tests.req('rejected', interval '11 months', 2);
select tests.req('pending', interval '13 months', 3);
select tests.req('approved', interval '13 months', 4);

select is(public.iron_purge_expired() - 'expired_invites' - 'devices', '{"access_log": 1, "rejected_requests": 1}'::jsonb, 'purge informa o que removeu');
select is((select count(*)::int from public.iron_access_log where at < now() - interval '6 months'), 0, 'purge_removes_only_expired: acesso de 7 meses saiu');
select is((select count(*)::int from public.iron_access_log), 1, 'purge_removes_only_expired: acesso de 5 meses ficou');
select results_eq($$select ftc_number from public.iron_team_requests order by 1$$, $$values (2), (3), (4)$$,
  'purge_removes_only_expired: só o recusado de 13 meses saiu');
select is((select count(*)::int from cron.job where jobname = 'iron-purge' and schedule = '17 3 * * *'), 1, 'agendamento diário criado');

select tests.as_user(:'u');
select throws_ok('select public.iron_purge_expired()', '42501', null, 'clientes não chamam a limpeza');
select tests.reset_role();

select * from finish();
rollback;
