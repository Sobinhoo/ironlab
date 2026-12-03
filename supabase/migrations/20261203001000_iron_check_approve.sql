-- approve-team-request lia profiles e iron_team_requests direto, mas as tabelas são
-- fechadas (nem o service_role tem SELECT): a leitura falhava e toda aprovação
-- virava "Sem permissão". Agora a função confere tudo por aqui, ANTES do convite.
begin;

create function public.iron_svc_check_approve(p_actor uuid, p_request uuid)
returns table (contact_email text, contact_name text)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_req public.iron_team_requests;
begin
  if not exists (select 1 from public.profiles where id = p_actor and role = 'admin_geral' and active) then
    raise exception 'Sem permissão para aprovar equipes.' using errcode = '42501';
  end if;
  select * into v_req from public.iron_team_requests where id = p_request;
  if not found then raise exception 'Pedido não encontrado.' using errcode = 'P0001'; end if;
  if v_req.status <> 'pending' then raise exception 'Este pedido já foi analisado.' using errcode = 'P0001'; end if;
  return query select v_req.contact_email::text, v_req.contact_name::text;
end $$;

revoke all on function public.iron_svc_check_approve(uuid, uuid) from public, anon, authenticated;
grant execute on function public.iron_svc_check_approve(uuid, uuid) to service_role;

commit;
