-- Funções da equipe e reserva de vagas (Task 6).
begin;
select plan(20);

update public.iron_terms_versions set active = false;
insert into public.iron_terms_versions (kind, version, body_md, sha256, active) values
  ('uso', 'e1', 'uso', encode(extensions.digest('uso', 'sha256'), 'hex'), true),
  ('privacidade', 'e1', 'priv', encode(extensions.digest('priv', 'sha256'), 'hex'), true),
  ('responsabilidade_tecnico', 'e1', 'resp', encode(extensions.digest('resp', 'sha256'), 'hex'), true);

select tests.create_user('dono@teste.dev') as dono \gset
select tests.create_user('adm@teste.dev') as adm \gset
select tests.create_user('tec-a@teste.dev') as teca \gset
select tests.create_user('tec-b@teste.dev') as tecb \gset
select tests.create_user('est-a@teste.dev') as esta \gset
select tests.create_user('est-b@teste.dev') as estb \gset
select tests.create_user('novo1@teste.dev') as novo1 \gset
select tests.create_user('novo2@teste.dev') as novo2 \gset
insert into public.iron_teams (name, ftc_number, institution, city, seat_limit)
values ('Equipe A', 99301, 'Escola', 'Cidade', 2) returning id as team_a \gset
insert into public.iron_teams (name, ftc_number, institution, city, seat_limit)
values ('Equipe B', 99302, 'Escola', 'Cidade', 5) returning id as team_b \gset
insert into public.profiles (id, display_name, role, active, team_id, protected) values
  (:'dono', 'Dono', 'admin_geral', true, null, true),
  (:'adm', 'Admin', 'admin_geral', true, null, false),
  (:'teca', 'Técnico A', 'tecnico', true, :'team_a', false),
  (:'tecb', 'Técnico B', 'tecnico', true, :'team_b', false),
  (:'esta', 'Estudante A', 'estudante', true, :'team_a', false),
  (:'estb', 'Estudante B', 'estudante', true, :'team_b', false);
insert into public.iron_terms_acceptances (user_id, terms_version_id)
select p.id, v.id from public.profiles p cross join public.iron_terms_versions v
where v.active and p.id in (:'teca', :'tecb', :'esta', :'estb') and v.kind = any (public.iron_required_kinds(p.role));

-- Lista da equipe.
select tests.as_user(:'esta');
select is((select count(*)::int from public.iron_team_members()), 2, 'estudante vê a própria equipe');
select is((select count(*)::int from public.iron_team_members() m where m ? 'email'), 0, 'estudante_sees_names_not_emails');
select throws_ok($$select public.iron_request_more_seats(3, 'mais')$$, '42501', null, 'estudante não pede vagas');
select tests.as_user(:'teca');
select is((select count(*)::int from public.iron_team_members() m where m ->> 'email' like '%@teste.dev'), 2, 'tecnico_sees_emails');

-- Gestão pelo técnico.
select throws_ok(format('select public.iron_set_student_active(%L, false)', :'estb'), '42501', null, 'tecnico_cannot_touch_other_team');
select throws_ok(format('select public.iron_set_student_active(%L, false)', :'tecb'), '42501', null, 'técnico não suspende outro técnico');
select lives_ok(format('select public.iron_set_student_active(%L, false)', :'esta'), 'técnico suspende estudante da equipe');
select lives_ok($$select public.iron_request_more_seats(3, 'Chegaram novos alunos')$$, 'pede mais vagas');
select throws_ok($$select public.iron_request_more_seats(4, 'de novo')$$, 'P0001', 'Já existe um pedido de vagas em análise.', 'um pedido pendente por vez');
select tests.reset_role();

-- Convites (Edge Function → service role).
select tests.as_service();
select is(public.iron_svc_add_member(:'teca', :'novo1', 'Novo 1', 'estudante', :'team_b'), :'team_a'::uuid,
  'svc_add_member_ignores_foreign_team');
select throws_ok(format($$select public.iron_svc_add_member(%L, %L, 'Novo 2', 'estudante')$$, :'teca', :'novo2'),
  'P0001', 'Sua equipe não tem vagas livres.', 'svc_add_member_full_team_rejected');
select throws_ok(format($$select public.iron_svc_add_member(%L, %L, 'Novo 2', 'tecnico')$$, :'teca', :'novo2'),
  '42501', null, 'técnico não convida técnico');
select throws_ok(format($$select public.iron_svc_add_member(%L, %L, 'Novo 2', 'tecnico', %L)$$, :'adm', :'novo2', :'team_b'),
  'P0001', 'Esta equipe já tem um técnico ativo. Suspenda-o antes de nomear outro.', 'admin respeita um técnico por equipe');
select is(public.iron_svc_add_member(:'adm', :'novo2', 'Novo 2', 'estudante', :'team_b'), :'team_b'::uuid, 'admin convida para a equipe escolhida');
select tests.reset_role();
select is((select team_id from public.profiles where id = :'novo1'), :'team_a'::uuid, 'convidado ficou na equipe do técnico');

-- Exclusão.
select tests.as_service();
select lives_ok(format('select public.iron_svc_check_delete(%L, %L)', :'teca', :'esta'), 'check_delete_rules: técnico exclui estudante da equipe');
select throws_ok(format('select public.iron_svc_check_delete(%L, %L)', :'teca', :'estb'), '42501', null, 'check_delete_rules: técnico não exclui de outra equipe');
select throws_ok(format('select public.iron_svc_check_delete(%L, %L)', :'adm', :'dono'), '42501', null, 'check_delete_rules: conta protegida');
select throws_ok(format('select public.iron_svc_check_delete(%L, %L)', :'adm', :'adm'), '42501', null, 'check_delete_rules: a própria conta');
select tests.reset_role();

delete from auth.users where id = :'esta';
select is((public.iron_team_json(:'team_a') ->> 'seats_used')::int, 1, 'deleting_student_frees_seat');

select * from finish();
rollback;
