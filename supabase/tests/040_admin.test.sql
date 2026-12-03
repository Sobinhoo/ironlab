-- Funções da Administração geral (Task 5).
begin;
select plan(32);

delete from public.iron_team_requests;
update public.iron_terms_versions set active = false;
insert into public.iron_terms_versions (kind, version, body_md, sha256, active) values
  ('uso', 'a1', 'uso', encode(extensions.digest('uso', 'sha256'), 'hex'), true),
  ('privacidade', 'a1', 'priv', encode(extensions.digest('priv', 'sha256'), 'hex'), true),
  ('responsabilidade_tecnico', 'a1', 'resp', encode(extensions.digest('resp', 'sha256'), 'hex'), true);

select tests.create_user('dono@teste.dev') as dono \gset
select tests.create_user('adm2@teste.dev') as adm \gset
select tests.create_user('tec@teste.dev') as tec \gset
select tests.create_user('est1@teste.dev') as est1 \gset
select tests.create_user('est2@teste.dev') as est2 \gset
select tests.create_user('antigo@teste.dev') as antigo \gset
select tests.create_user('novo-tec@teste.dev') as novotec \gset
insert into public.iron_teams (name, ftc_number, institution, city, seat_limit)
values ('Equipe Admin', 99201, 'Escola', 'Cidade', 2) returning id as team \gset
insert into public.profiles (id, display_name, role, active, team_id, protected) values
  (:'dono', 'Dono', 'admin_geral', true, null, true),
  (:'adm', 'Admin 2', 'admin_geral', true, null, false),
  (:'tec', 'Técnico', 'tecnico', true, :'team', false),
  (:'est1', 'Estudante 1', 'estudante', true, :'team', false),
  (:'est2', 'Estudante 2', 'estudante', true, :'team', false),
  (:'antigo', 'Conta antiga', 'estudante', false, null, false);
insert into public.iron_terms_acceptances (user_id, terms_version_id)
select u, v.id from unnest(array[:'est1', :'est2']::uuid[]) u, public.iron_terms_versions v
where v.active and v.kind in ('uso', 'privacidade');

insert into public.iron_team_requests (
  team_name, ftc_number, season, founded_year, institution, institution_type, city, state, expected_students,
  student_age_bands, contact_name, contact_email, contact_phone, contact_relation, institution_authorized,
  intended_use, terms_versions, declarations, ip_hash)
values ('Equipe Nova', 99299, '2026-2027', 2020, 'Escola Nova', 'escola_publica', 'Cidade', 'SP', 6,
  array['16_17'], 'Novo Técnico', 'novo-tec@teste.dev', '11999990000', 'professor', 'sim',
  'Usar o IRONLab para manutenção do robô.', '{}', '[]', 'ip')
returning id as req \gset
insert into public.iron_team_requests (
  team_name, ftc_number, season, founded_year, institution, institution_type, city, state, expected_students,
  student_age_bands, contact_name, contact_email, contact_phone, contact_relation, institution_authorized,
  intended_use, terms_versions, declarations, ip_hash)
values ('Equipe Recusada', 99298, '2026-2027', 2020, 'Escola', 'escola_publica', 'Cidade', 'SP', 6,
  array['16_17'], 'Fulano', 'fulano@teste.dev', '11999990000', 'professor', 'sim',
  'Usar o IRONLab para manutenção do robô.', '{}', '[]', 'ip')
returning id as req2 \gset

-- Quem não é admin_geral recebe 42501 em todas as funções administrativas.
select tests.as_user(:'tec');
select throws_ok($$select * from public.iron_admin_list_requests()$$, '42501', null, 'non_admin: list_requests');
select throws_ok(format('select public.iron_admin_reject_request(%L, %L)', :'req2', 'x'), '42501', null, 'non_admin: reject_request');
select throws_ok($$select * from public.iron_admin_list_teams()$$, '42501', null, 'non_admin: list_teams');
select throws_ok(format('select public.iron_admin_team_detail(%L)', :'team'), '42501', null, 'non_admin: team_detail');
select throws_ok(format('select public.iron_admin_set_seat_limit(%L, 9)', :'team'), '42501', null, 'non_admin: set_seat_limit');
select throws_ok(format('select public.iron_admin_resolve_seat_request(%L, true, 9)', :'team'), '42501', null, 'non_admin: resolve_seat_request');
select throws_ok(format($$select public.iron_admin_set_team_status(%L, 'suspended')$$, :'team'), '42501', null, 'non_admin: set_team_status');
select throws_ok(format($$select public.iron_admin_transfer_member(%L, %L, 'estudante')$$, :'antigo', :'team'), '42501', null, 'non_admin: transfer_member');
select throws_ok(format('select public.iron_admin_set_profile_active(%L, false)', :'est1'), '42501', null, 'non_admin: set_profile_active');
select throws_ok($$select public.iron_admin_publish_terms('uso', 'x', 'y')$$, '42501', null, 'non_admin: publish_terms');
select throws_ok($$select * from public.iron_admin_list_audit()$$, '42501', null, 'non_admin: list_audit');
select tests.reset_role();

-- Aprovação (Edge Function → service role).
select tests.as_service();
select throws_ok(format('select public.iron_svc_approve_team_request(%L, %L, 4, %L)', :'tec', :'req', :'novotec'),
  '42501', null, 'approve: ator precisa ser admin_geral');
select throws_ok(format('select * from public.iron_svc_check_approve(%L, %L)', :'tec', :'req'),
  '42501', null, 'check_approve: ator precisa ser admin_geral');
select is((select count(*)::int from public.iron_svc_check_approve(:'adm', :'req')), 1, 'check_approve: devolve o contato do pedido pendente');
select public.iron_svc_approve_team_request(:'adm', :'req', 4, :'novotec') as newteam \gset
select throws_ok(format('select * from public.iron_svc_check_approve(%L, %L)', :'adm', :'req'),
  'P0001', 'Este pedido já foi analisado.', 'check_approve: pedido já analisado');
select tests.reset_role();
select results_eq(
  format($$select t.name, t.seat_limit, t.status::text, p.role::text, p.team_id = t.id
           from public.iron_teams t join public.profiles p on p.id = %L where t.id = %L$$, :'novotec', :'newteam'),
  $$values ('Equipe Nova', 4, 'active', 'tecnico', true)$$,
  'approve_creates_team_and_tecnico');
select is((select status::text from public.iron_team_requests where id = :'req'), 'approved', 'pedido marcado como aprovado');

select tests.as_user(:'adm');
select is((select count(*)::int from public.iron_admin_list_requests() r where r ->> 'kind' = 'team'), 1, 'list_requests mostra só pendentes');
select lives_ok(format('select public.iron_admin_reject_request(%L, %L)', :'req2', 'Número FTC não encontrado'), 'reject');
select throws_ok(format('select public.iron_admin_reject_request(%L, %L)', :'req2', 'de novo'), 'P0001', 'Este pedido já foi analisado.', 'reject duas vezes');
select tests.reset_role();
select results_eq(format($$select status::text, review_note from public.iron_team_requests where id = %L$$, :'req2'),
  $$values ('rejected', 'Número FTC não encontrado')$$, 'reject_sets_note');

select tests.as_user(:'adm');
select throws_ok(format('select public.iron_admin_set_seat_limit(%L, 1)', :'team'),
  'P0001', 'O limite não pode ficar abaixo das vagas ocupadas (2).', 'seat_limit_below_used_rejected');
select is((select (t ->> 'seats_used')::int from public.iron_admin_list_teams() t where t ->> 'id' = :'team'), 2, 'list_teams mostra vagas usadas');
select throws_ok(format($$select public.iron_admin_transfer_member(%L, %L, 'estudante')$$, :'antigo', :'team'),
  'P0001', 'A equipe não tem vagas livres.', 'transfer para equipe lotada');
select lives_ok(format('select public.iron_admin_set_seat_limit(%L, 3)', :'team'), 'aumenta vagas');
select lives_ok(format($$select public.iron_admin_transfer_member(%L, %L, 'estudante')$$, :'antigo', :'team'), 'transfer com vaga');
select throws_ok(format('select public.iron_admin_set_profile_active(%L, false)', :'dono'), '42501', 'Conta protegida.', 'cannot_deactivate_protected');
select tests.reset_role();
select results_eq(
  format($$select p.active, p.team_id::text, (select count(*)::int from public.audit_logs a where a.target_id = p.id and a.action = 'profile.transfer')
           from public.profiles p where p.id = %L$$, :'antigo'),
  format($$values (true, %L, 1)$$, :'team'),
  'transfer_moves_member_and_audits');

select tests.as_user(:'adm');
select lives_ok(format($$select public.iron_admin_set_team_status(%L, 'suspended')$$, :'team'), 'suspende equipe');
select tests.reset_role();
select tests.set_claims(:'est1');
select throws_ok('select public.iron_require()', '42501', 'O acesso da sua equipe está suspenso.', 'suspend_team_blocks_members');
select tests.reset_role();

select tests.as_user(:'adm');
select lives_ok($$select public.iron_admin_publish_terms('uso', 'a2', 'Novo texto de uso')$$, 'publica termo');
select tests.reset_role();
select tests.set_claims(:'est2');
select is((select count(*)::int from public.iron_pending_terms(:'est2')), 1, 'publish_terms_makes_new_version_pending');
select tests.reset_role();

select * from finish();
rollback;
