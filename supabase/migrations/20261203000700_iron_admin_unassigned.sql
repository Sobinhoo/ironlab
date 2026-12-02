-- IRONLab 0.32 — contas sem equipe (contas antigas bloqueadas na migração).
begin;

create function public.iron_admin_list_unassigned()
returns setof jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.iron_require(array['admin_geral']::public.iron_role[]);
  return query
    select jsonb_build_object('id', p.id, 'display_name', p.display_name, 'email', u.email,
                              'role', p.role, 'active', p.active, 'created_at', p.created_at)
    from public.profiles p join auth.users u on u.id = p.id
    where p.team_id is null and p.role <> 'admin_geral'
    order by p.display_name;
end $$;

grant execute on function public.iron_admin_list_unassigned() to authenticated;

commit;
