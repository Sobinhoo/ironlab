-- Correções da revisão final: convites, provas de aceite, convites pendentes e auditoria de leitura.
begin;
select plan(20);

update public.iron_terms_versions set active = false;
insert into public.iron_terms_versions (kind, version, body_md, sha256, active) values
  ('uso', 'f1', 'uso', encode(extensions.digest('uso', 'sha256'), 'hex'), true),
  ('privacidade', 'f1', 'priv', encode(extensions.digest('priv', 'sha256'), 'hex'), true),
  ('responsabilidade_tecnico', 'f1', 'resp', encode(extensions.digest('resp', 'sha256'), 'hex'), true);

select tests.create_user('adm-f@teste.dev') as adm \gset
select tests.create_user('tec-a-f@teste.dev') as teca \gset
select tests.create_user('tec-b-f@teste.dev') as tecb \gset
select tests.create_user('Pendente-F@teste.dev') as pend \gset
select tests.create_user('ativo-f@teste.dev') as ativo \gset
select tests.create_user('outro-f@teste.dev') as outro \gset
select tests.create_user('sem-perfil-f@teste.dev') as semperfil \gset
update auth.users set last_sign_in_at = now() where id in (:'adm', :'teca', :'tecb', :'ativo', :'outro');
insert into public.iron_teams (name, ftc_number, institution, city, seat_limit) values ('Equipe FA', 99901, 'E', 'C', 2) returning id as ta \gset
insert into public.iron_teams (name, ftc_number, institution, city, seat_limit) values ('Equipe FB', 99902, 'E', 'C', 5) returning id as tb \gset
insert into public.profiles (id, display_name, role, active, team_id) values
  (:'adm', 'Admin F', 'admin_geral', true, null),
  (:'teca', 'Técnico A', 'tecnico', true, :'ta'),
  (:'tecb', 'Técnico B', 'tecnico', true, :'tb'),
  (:'pend', 'Pendente', 'estudante', true, :'ta'),
  (:'ativo', 'Ativo', 'estudante', true, :'ta'),
  (:'outro', 'Outro', 'estudante', true, :'tb');
insert into public.iron_terms_acceptances (user_id, terms_version_id)
select p.id, v.id from public.profiles p cross join public.iron_terms_versions v
where v.active and p.id in (:'teca', :'tecb', :'outro') and v.kind = any (public.iron_required_kinds(p.role));

select tests.as_service();
-- E-mail já cadastrado (o convite não deve tocar em contas existentes).
select is(public.iron_svc_email_exists('pendente-f@TESTE.dev'), true, 'email_exists ignora maiúsculas');
select is(public.iron_svc_email_exists('ninguem@teste.dev'), false, 'email_exists: inexistente');
-- Desfazer convite só apaga usuários sem perfil.
select is(public.iron_svc_can_rollback_invite(:'pend'), false, 'não desfaz conta que já tem perfil');
select is(public.iron_svc_can_rollback_invite(:'semperfil'), true, 'desfaz usuário recém-criado sem perfil');
-- Checagem antes de enviar o e-mail de convite.
select throws_ok(format($$select public.iron_svc_check_invite(%L, 'estudante')$$, :'teca'),
  'P0001', 'Sua equipe não tem vagas livres.', 'check_invite: equipe lotada, antes do e-mail');
select is(public.iron_svc_check_invite(:'tecb', 'estudante', :'ta'), :'tb'::uuid, 'check_invite: técnico sempre na própria equipe');
select throws_ok(format($$select public.iron_svc_check_invite(%L, 'tecnico')$$, :'tecb'), '42501', null, 'check_invite: técnico não convida técnico');
-- Reenvio de convite pendente.
select is(public.iron_svc_check_resend(:'teca', 'PENDENTE-f@teste.dev'), :'pend'::uuid, 'resend: convite pendente da própria equipe');
select throws_ok(format($$select public.iron_svc_check_resend(%L, 'outro-f@teste.dev')$$, :'teca'), '42501', null, 'resend: outra equipe');
select throws_ok(format($$select public.iron_svc_check_resend(%L, 'ativo-f@teste.dev')$$, :'teca'), 'P0001',
  'Esta pessoa já entrou no IRONLab; não há convite pendente.', 'resend: quem já entrou');
select tests.reset_role();

update public.iron_teams set status = 'suspended' where id = :'tb';
select tests.as_service();
select throws_ok(format($$select public.iron_svc_check_invite(%L, 'estudante')$$, :'tecb'), '42501', null, 'check_invite: equipe suspensa');
select tests.reset_role();

-- Técnico vê quem ainda não aceitou o convite.
select tests.as_user(:'teca');
select is((select (m ->> 'pending')::boolean from public.iron_team_members() m where m ->> 'id' = :'pend'), true, 'membro com convite pendente');
select is((select (m ->> 'pending')::boolean from public.iron_team_members() m where m ->> 'id' = :'ativo'), false, 'membro que já entrou');

-- Leitura administrativa fica registrada.
select tests.as_user(:'adm');
select lives_ok(format('select public.iron_admin_team_detail(%L)', :'ta'), 'admin abre a equipe');
select lives_ok(format('select public.iron_admin_team_detail(%L)', :'ta'), 'admin abre a equipe de novo');
select tests.reset_role();
select is((select count(*)::int from public.audit_logs where actor_id = :'adm' and action = 'admin.view_team' and team_id = :'ta'), 1,
  'leitura da equipe pela Administração auditada uma vez a cada 30 minutos');

-- Excluir a conta mantém as provas de aceite e os registros de acesso.
select array_agg(id)::text as ativo_terms from public.iron_terms_versions where active and kind in ('uso', 'privacidade') \gset
select tests.as_user(:'ativo');
select public.iron_accept_terms(:'ativo_terms'::uuid[]);
select public.iron_me();
select tests.reset_role();
delete from auth.users where id = :'ativo';
select ok((select count(*) from public.iron_terms_acceptances where user_id = :'ativo') = 2, 'aceites ficam após a exclusão da conta');
select ok((select bool_and(email = 'ativo-f@teste.dev') from public.iron_terms_acceptances where user_id = :'ativo'), 'aceite guarda o e-mail de quem aceitou');
select ok((select count(*) from public.iron_access_log where user_id = :'ativo') = 1, 'registro de acesso fica após a exclusão');

-- Convites não aceitos em 7 dias expiram e liberam a vaga.
update auth.users set created_at = now() - interval '8 days' where id = :'pend';
select is((public.iron_purge_expired() ->> 'expired_invites')::int, 1, 'convite expirado removido pela limpeza');

select * from finish();
rollback;
