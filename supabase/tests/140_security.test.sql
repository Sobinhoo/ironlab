-- Segurança da conta: aparelhos e limite por conta, aparelho desconectado,
-- exigência de registro, verificação em duas etapas e histórico de acessos.
begin;
select plan(52);

select tests.create_user('seg-tec@teste.dev') as tec \gset
select tests.create_user('seg-est@teste.dev') as est \gset
select tests.create_user('seg-adm@teste.dev') as adm \gset
select tests.create_user('seg-adm2@teste.dev') as adm2 \gset
insert into public.iron_teams (name, ftc_number, institution, city, seat_limit)
values ('Equipe Segura', 99601, 'Escola', 'Fortaleza', 3) returning id as team \gset
insert into public.profiles (id, display_name, role, active, team_id) values
  (:'tec', 'Técnica Segura', 'tecnico', true, :'team'),
  (:'est', 'Estudante Seguro', 'estudante', true, :'team'),
  (:'adm', 'Admin Seg', 'admin_geral', true, null),
  (:'adm2', 'Admin Seg 2', 'admin_geral', true, null);
insert into public.iron_terms_acceptances (user_id, terms_version_id)
select u.id, v.id from (values (:'tec'::uuid), (:'est'::uuid)) as u(id)
cross join public.iron_terms_versions v where v.active
on conflict do nothing;

-- Sessões do Supabase Auth usadas no teste (s1–s5 da técnica, a1 do admin).
select gen_random_uuid() as s1 \gset
select gen_random_uuid() as s2 \gset
select gen_random_uuid() as s3 \gset
select gen_random_uuid() as s4 \gset
select gen_random_uuid() as s5 \gset
select gen_random_uuid() as s9 \gset
select gen_random_uuid() as a1 \gset
insert into auth.sessions (id, user_id) values
  (:'s1', :'tec'), (:'s2', :'tec'), (:'s3', :'tec'), (:'s4', :'tec'), (:'s5', :'tec'), (:'s9', :'tec'), (:'a1', :'adm');

-- ---------- Registro e limite (padrão: 3 aparelhos por conta) ----------
select tests.as_session(:'tec', :'s1');
select is(public.iron_device_checkin(repeat('a', 43), 'Windows · Chrome', 'web') ->> 'status', 'ok',
  'primeiro aparelho registrado');
select is(public.iron_device_checkin(repeat('a', 43), 'Windows · Chrome', 'web') ->> 'status', 'ok',
  'mesma sessão: só atualiza o "visto por último"');
select is((public.iron_my_devices() ->> 'limit')::int, 3, 'limite padrão de 3 aparelhos');
select ok((public.iron_my_devices() -> 'devices' -> 0 ->> 'current')::boolean, 'aparelho atual marcado');
select throws_ok($$select public.iron_device_checkin('curta', 'X', 'web')$$, 'P0001', null,
  'identificador de aparelho inválido é recusado');

select tests.as_session(:'tec', :'s2');
select is(public.iron_device_checkin(repeat('b', 43), 'Android · Chrome', 'pwa') ->> 'status', 'ok', 'segundo aparelho');
select tests.as_session(:'tec', :'s3');
select is(public.iron_device_checkin(repeat('c', 43), 'iPhone · Safari', 'web') ->> 'status', 'ok', 'terceiro aparelho');
select tests.as_session(:'tec', :'s4');
select is(public.iron_device_checkin(repeat('d', 43), 'Linux · Firefox', 'web') ->> 'status', 'limit',
  'quarto aparelho barrado pelo limite');
select is(jsonb_array_length(public.iron_device_checkin(repeat('d', 43), 'Linux · Firefox', 'web') -> 'devices'), 3,
  'o aviso de limite lista os aparelhos para desconectar');
select is((public.iron_my_devices() ->> 'limit')::int, 3, 'lista de aparelhos funciona mesmo barrado');

-- Desconecta o terceiro aparelho a partir do quarto: a sessão dele no Auth acaba.
select tests.reset_role();
select (select id from public.iron_devices where label = 'iPhone · Safari') as dev3 \gset
select tests.as_session(:'tec', :'s4');
select lives_ok(format('select public.iron_revoke_my_device(%L)', :'dev3'), 'pessoa desconecta um aparelho seu');
select tests.reset_role();
select ok(not exists (select 1 from auth.sessions where id = :'s3'), 'a sessão do aparelho desconectado foi encerrada');
select tests.as_session(:'tec', :'s4');
select is(public.iron_device_checkin(repeat('d', 43), 'Linux · Firefox', 'web') ->> 'status', 'ok',
  'com uma vaga livre, o quarto aparelho entra');

-- O aparelho desconectado não volta na mesma sessão.
select tests.as_session(:'tec', :'s3');
select is(public.iron_device_checkin(repeat('c', 43), 'iPhone · Safari', 'web') ->> 'status', 'revoked',
  'aparelho desconectado é avisado');
select is(tests.error_hint('select public.iron_team_members()'), 'device_revoked',
  'funções do app recusam a sessão do aparelho desconectado');
select throws_ok('select public.iron_session_check()', '42501', null, 'Edge Functions também recusam');

-- Novo login nesse aparelho: conta no limite de novo.
select tests.as_session(:'tec', :'s5');
select is(public.iron_device_checkin(repeat('c', 43), 'iPhone · Safari', 'web') ->> 'status', 'limit',
  'novo login no aparelho desconectado respeita o limite');

-- ---------- Administração ----------
select tests.as_session(:'adm', :'a1');
select is(public.iron_device_checkin(repeat('z', 43), 'Windows · Edge', 'desktop') ->> 'status', 'ok', 'admin registra o aparelho');
select lives_ok(format('select public.iron_admin_set_device_limit(%L, 4)', :'team'), 'admin define 4 aparelhos para a equipe');
select throws_ok(format('select public.iron_admin_set_device_limit(%L, 0)', :'team'), 'P0001', null, 'limite fora da faixa é recusado');
select is(jsonb_array_length(public.iron_admin_team_devices(:'team') -> 'members'), 2, 'admin vê os integrantes da equipe');
select is((select (m ->> 'devices')::jsonb from jsonb_array_elements(public.iron_admin_team_devices(:'team') -> 'members') m
           where m ->> 'id' = :'tec') ->> 0 is not null, true, 'admin vê os aparelhos da técnica');
select is((select jsonb_array_length(m -> 'devices') from jsonb_array_elements(public.iron_admin_team_devices(:'team') -> 'members') m
           where m ->> 'id' = :'tec'), 3, 'três aparelhos ativos da técnica');
select ok((select (t ->> 'device_limit')::int = 4 and (t ->> 'custom_limit')::boolean
           from jsonb_array_elements(public.iron_admin_security_overview() -> 'teams') t where t ->> 'id' = :'team'),
  'visão geral mostra o limite próprio da equipe');

select tests.as_session(:'tec', :'s5');
select is(public.iron_device_checkin(repeat('c', 43), 'iPhone · Safari', 'web') ->> 'status', 'ok',
  'com o limite 4, o aparelho volta a entrar');
select tests.reset_role();
select ok((select revoked_at is null and session_id = :'s5' from public.iron_devices where id = :'dev3'),
  'o mesmo registro do aparelho é reaproveitado');

-- Exigir aparelho registrado.
select tests.as_user(:'adm');
select throws_ok('select public.iron_admin_set_security(true, 3)', 'P0001', null,
  'admin sem aparelho registrado não liga a exigência (perderia o acesso)');
select tests.as_session(:'adm', :'a1');
select is(public.iron_admin_set_security(true, 3), '{"require_device": true, "default_device_limit": 3}'::jsonb,
  'admin exige aparelho registrado');
select tests.as_session(:'tec', :'s9');
select is(tests.error_hint('select public.iron_team_members()'), 'device_required',
  'sessão sem aparelho registrado é recusada quando exigido');
select tests.as_session(:'tec', :'s1');
select lives_ok('select public.iron_team_members()', 'sessão de aparelho registrado continua funcionando');
select lives_ok('select public.iron_session_check()', 'Edge Functions aceitam o aparelho registrado');

select tests.as_session(:'est', gen_random_uuid());
select throws_ok('select public.iron_admin_team_devices(gen_random_uuid())', '42501', null, 'estudante não vê aparelhos da equipe');
select throws_ok('select public.iron_admin_set_security(false, 3)', '42501', null, 'estudante não muda a segurança');

-- Admin desconecta um aparelho de alguém da equipe.
select tests.reset_role();
select (select id from public.iron_devices where label = 'Android · Chrome') as dev2 \gset
select tests.as_session(:'adm', :'a1');
select lives_ok(format('select public.iron_admin_revoke_device(%L)', :'dev2'), 'admin desconecta um aparelho');
select is(public.iron_admin_set_security(false, 3) ->> 'require_device', 'false', 'admin volta a não exigir');

-- ---------- Verificação em duas etapas ----------
select tests.reset_role();
select gen_random_uuid() as factor \gset
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
values (:'factor', :'tec', 'IRONLab', 'totp', 'unverified', now(), now());
update auth.mfa_factors set status = 'verified', updated_at = now() where id = :'factor';
select is((select count(*)::int from public.audit_logs where target_id = :'tec' and action = 'mfa.enable'), 1,
  'ativar a verificação em duas etapas fica na auditoria');

select tests.as_session(:'tec', :'s1', 'aal1');
select is(tests.error_hint('select public.iron_team_members()'), 'mfa_required', 'sem o código (aal1) as funções recusam');
select is(tests.error_hint($$select public.iron_device_checkin(repeat('a', 43), 'Windows · Chrome', 'web')$$), 'mfa_required',
  'o registro do aparelho também espera o código');
select ok((public.iron_me() -> 'security' ->> 'mfa')::boolean, 'iron_me informa que a conta usa duas etapas');
select tests.as_session(:'tec', :'s1', 'aal2');
select lives_ok('select public.iron_team_members()', 'com o código confirmado (aal2) funciona');

select tests.as_session(:'adm2', gen_random_uuid());
select lives_ok(format('select public.iron_admin_reset_mfa(%L)', :'tec'), 'admin remove a verificação de quem perdeu o celular');
select throws_ok(format('select public.iron_admin_reset_mfa(%L)', :'adm2'), '42501', null, 'admin não remove a própria pelo painel');
select tests.reset_role();
select is((select count(*)::int from public.audit_logs where target_id = :'tec' and action in ('mfa.reset', 'mfa.disable')), 1,
  'a remoção pela Administração fica registrada uma vez');
select tests.as_session(:'tec', :'s1', 'aal1');
select lives_ok('select public.iron_team_members()', 'sem fator, a senha basta de novo');

-- ---------- Histórico e "sair dos outros aparelhos" ----------
select public.iron_me();
select ok(jsonb_array_length(public.iron_my_access_log() -> 'accesses') >= 1, 'histórico mostra os acessos');
select ok((select bool_or((e ->> 'current')::boolean) from jsonb_array_elements(public.iron_my_access_log() -> 'accesses') e),
  'acesso da sessão atual marcado');
select ok((select bool_or(e ->> 'action' = 'device.refused') from jsonb_array_elements(public.iron_my_access_log() -> 'events') e),
  'eventos mostram o aparelho barrado pelo limite');
select is(public.iron_revoke_my_other_devices(), 2, 'sair dos outros aparelhos desconecta os demais');
select is(jsonb_array_length(public.iron_my_devices() -> 'devices'), 1, 'só o aparelho atual continua');
select lives_ok('select public.iron_device_signout()', 'sair neste aparelho');
select is(jsonb_array_length(public.iron_my_devices() -> 'devices'), 0, 'sair libera a vaga do aparelho');

-- ---------- Retenção ----------
select tests.reset_role();
update public.iron_devices set last_seen_at = now() - interval '7 months', revoked_at = now() - interval '7 months' where user_id = :'tec';
select is((public.iron_purge_expired() ->> 'devices')::int >= 1, true, 'aparelhos sem uso há 6 meses saem do registro');

select * from finish();
rollback;
