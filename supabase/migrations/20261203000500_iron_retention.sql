-- IRONLab 0.32 — retenção automática (Política de Privacidade §7).
-- Registros de acesso: 6 meses (Marco Civil, art. 15). Pedidos recusados: 12 meses.
-- Auditoria e aceites (5 anos após o fim da relação) não são apagados automaticamente.
begin;

create extension if not exists pg_cron;

create function public.iron_purge_expired()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_access integer;
  v_requests integer;
begin
  delete from public.iron_access_log where at < now() - interval '6 months';
  get diagnostics v_access = row_count;
  delete from public.iron_team_requests
   where status = 'rejected' and reviewed_at < now() - interval '12 months';
  get diagnostics v_requests = row_count;
  return jsonb_build_object('access_log', v_access, 'rejected_requests', v_requests);
end $$;

revoke execute on function public.iron_purge_expired() from public, anon, authenticated;
grant execute on function public.iron_purge_expired() to service_role;

select cron.schedule('iron-purge', '17 3 * * *', 'select public.iron_purge_expired()');

commit;
