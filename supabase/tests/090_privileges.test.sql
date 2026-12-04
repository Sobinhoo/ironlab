-- Invariantes de segurança (revisão final): nenhuma função ou tabela de public
-- é acessível a anon/authenticated fora da lista permitida.
begin;
select plan(4);

create temp table allow_auth(name text) on commit drop;
insert into allow_auth values
  ('iron_me'), ('iron_accept_terms'), ('iron_active_terms'),
  ('iron_team_members'), ('iron_set_student_active'), ('iron_request_more_seats'),
  ('iron_admin_list_requests'), ('iron_admin_reject_request'), ('iron_admin_list_teams'),
  ('iron_admin_team_detail'), ('iron_admin_set_seat_limit'), ('iron_admin_resolve_seat_request'),
  ('iron_admin_set_team_status'), ('iron_admin_transfer_member'), ('iron_admin_set_profile_active'),
  ('iron_admin_publish_terms'), ('iron_admin_list_audit'), ('iron_admin_list_unassigned'), ('iron_admin_report'),
  ('iron_robots_list'), ('iron_robot_create'), ('iron_robot_pull'), ('iron_robot_push'), ('iron_robot_archive'),
  ('iron_can_access_robot_topic'), ('iron_team_set_map_theme'),
  ('iron_device_checkin'), ('iron_my_devices'), ('iron_revoke_my_device'), ('iron_revoke_my_other_devices'), ('iron_device_signout'),
  ('iron_my_access_log'), ('iron_session_check'), ('iron_admin_security_overview'), ('iron_admin_team_devices'),
  ('iron_admin_set_security'), ('iron_admin_set_device_limit'), ('iron_admin_revoke_device'), ('iron_admin_reset_mfa'),
  ('iron_tasks_list'), ('iron_task_save'), ('iron_task_move'), ('iron_task_delete'),
  ('iron_journal_list'), ('iron_journal_save'), ('iron_journal_delete'), ('iron_journal_review'),
  ('iron_learning_mine'), ('iron_learning_record'), ('iron_learning_team');

select is(
  (select coalesce(array_agg(p.proname::text order by p.proname), '{}')
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute')
     and p.proname <> 'iron_active_terms'),
  '{}'::text[], 'anon só executa iron_active_terms');

select is(
  (select coalesce(array_agg(p.proname::text order by p.proname), '{}')
   from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and has_function_privilege('authenticated', p.oid, 'execute')
     and p.proname not in (select name from allow_auth)),
  '{}'::text[], 'authenticated só executa as RPCs documentadas');

select is(
  (select coalesce(array_agg(c.relname::text order by c.relname), '{}')
   from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p')
     and (has_table_privilege('anon', c.oid, 'select, insert, update, delete')
          or has_table_privilege('authenticated', c.oid, 'select, insert, update, delete'))),
  '{}'::text[], 'nenhuma tabela de public acessível a anon/authenticated');

-- Funções criadas no futuro por postgres também nascem fechadas.
create function public.iron_tmp_probe() returns int language sql as 'select 1';
select ok(not has_function_privilege('anon', 'public.iron_tmp_probe()', 'execute'),
  'função nova não nasce executável por PUBLIC');

select * from finish();
rollback;
