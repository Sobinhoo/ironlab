-- Pedido de adesão público (Task 4).
begin;
select plan(8);

delete from public.iron_team_requests;
update public.iron_terms_versions set active = false;
insert into public.iron_terms_versions (kind, version, body_md, sha256, active) values
  ('uso', 'r1', 'uso', encode(extensions.digest('uso', 'sha256'), 'hex'), true),
  ('privacidade', 'r1', 'priv', encode(extensions.digest('priv', 'sha256'), 'hex'), true),
  ('responsabilidade_tecnico', 'r1', 'resp', encode(extensions.digest('resp', 'sha256'), 'hex'), true);

create function tests.request_payload(p_email text, p_ftc int) returns jsonb language sql as $$
  select jsonb_build_object(
    'team_name', 'Equipe ' || p_ftc, 'ftc_number', p_ftc, 'season', '2026-2027', 'founded_year', 2020,
    'institution', 'Escola Teste', 'institution_type', 'escola_publica', 'city', 'Cidade', 'state', 'SP',
    'expected_students', 8, 'student_age_bands', jsonb_build_array('16_17'),
    'contact_name', 'Responsável Teste', 'contact_email', p_email, 'contact_phone', '11999990000',
    'contact_relation', 'professor', 'contact_relation_other', null, 'institution_authorized', 'sim',
    'intended_use', 'Mapear a parte elétrica do robô e registrar manutenção.',
    'hardware', jsonb_build_array('control_hub'), 'hardware_other', null, 'how_found', null, 'message', null,
    'terms_versions', (select jsonb_agg(id) from public.iron_terms_versions where active),
    'declarations', jsonb_build_array('teste'));
$$;
grant execute on function tests.request_payload(text, int) to service_role, authenticated;

select tests.as_service();
select lives_ok($$select public.iron_svc_submit_team_request(tests.request_payload('Resp@Escola.dev', 12001), 'ip-a')$$, 'envio aceito');
select tests.reset_role();
select results_eq(
  $$select status::text, contact_email, ftc_number from public.iron_team_requests$$,
  $$values ('pending', 'resp@escola.dev', 12001)$$,
  'submit_inserts_pending (e-mail normalizado)');

select tests.as_service();
select lives_ok($$select public.iron_svc_submit_team_request(tests.request_payload('resp@escola.dev', 12002), 'ip-b')$$, 'e-mail repetido não lança erro');
select tests.reset_role();
select is((select count(*)::int from public.iron_team_requests), 1, 'submit_duplicate_email_is_silent');

select tests.create_user('ja-tem-conta@teste.dev') as existing \gset
select tests.as_service();
select public.iron_svc_submit_team_request(tests.request_payload('ja-tem-conta@teste.dev', 12003), 'ip-c');
select public.iron_svc_submit_team_request(tests.request_payload('a1@teste.dev', 12011), 'ip-d');
select public.iron_svc_submit_team_request(tests.request_payload('a2@teste.dev', 12012), 'ip-d');
select public.iron_svc_submit_team_request(tests.request_payload('a3@teste.dev', 12013), 'ip-d');
select public.iron_svc_submit_team_request(tests.request_payload('a4@teste.dev', 12014), 'ip-d');
select tests.reset_role();
select is((select count(*)::int from public.iron_team_requests where contact_email = 'ja-tem-conta@teste.dev'), 0,
  'submit_existing_account_is_silent');
select is((select count(*)::int from public.iron_team_requests where ip_hash = 'ip-d'), 3, 'submit_throttle_ip');

select tests.as_service();
select throws_ok(
  $$select public.iron_svc_submit_team_request(tests.request_payload('b1@teste.dev', 12021) || '{"terms_versions": []}', 'ip-e')$$,
  'P0001', 'Os termos foram atualizados. Recarregue a página e aceite a versão atual.', 'termos desatualizados são recusados');

select tests.create_user('curioso@teste.dev') as curioso \gset
select tests.as_user(:'curioso');
select throws_ok($$select public.iron_svc_submit_team_request(tests.request_payload('c@teste.dev', 12031), 'x')$$,
  '42501', null, 'svc_not_callable_by_authenticated');
select tests.reset_role();

select * from finish();
rollback;
