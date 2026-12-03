-- O painel da Administração recarrega listas sozinho (ao abrir abas, depois de cada
-- ação). Cada leitura virava uma linha de auditoria, e a auditoria se enchia de
-- "Administração abriu a equipe" repetidos. Agora uma leitura (admin.view_*) igual
-- à anterior — mesma pessoa, equipe e detalhes — só é registrada de novo depois de
-- 30 minutos. Ações que mudam dados continuam sempre registradas.
begin;

create or replace function public.iron_audit(
  p_actor uuid, p_target uuid, p_team uuid, p_action text, p_before jsonb default null, p_after jsonb default null
) returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if p_action like 'admin.view%' and exists (
       select 1 from public.audit_logs
        where action = p_action and actor_id is not distinct from p_actor
          and team_id is not distinct from p_team and target_id is not distinct from p_target
          and after_state is not distinct from p_after
          and created_at > now() - interval '30 minutes') then
    return;
  end if;
  insert into public.audit_logs (actor_id, target_id, team_id, action, before_state, after_state)
  values (p_actor, p_target, p_team, p_action, p_before, p_after);
end $$;

create index if not exists iron_audit_actor_action_idx on public.audit_logs (actor_id, action, created_at desc);

commit;
