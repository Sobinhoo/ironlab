-- IRONLab 0.32 — papéis admin_geral/tecnico/estudante, equipes e tabelas fechadas.
-- Spec: docs/superpowers/specs/2026-12-02-equipes-e-permissoes-design.md (seções 5–7).
begin;

-- 0. Objetos da nuvem antiga (branch roadmap). Estão vazios em produção e o
--    projeto 2 vai redesenhá-los. Se houver dados, a migração para aqui.
do $$
begin
  if exists (select 1 from public.iron_projects)
     or exists (select 1 from public.iron_project_revisions)
     or exists (select 1 from public.iron_team_members)
     or exists (select 1 from public.iron_teams) then
    raise exception 'Migração abortada: as tabelas iron_* antigas têm dados. Faça backup e revise antes de continuar.';
  end if;
end $$;

drop function if exists public.iron_save_project(uuid, bigint, jsonb, text);
drop table public.iron_project_revisions, public.iron_projects, public.iron_team_members, public.iron_teams cascade;
drop function if exists public.iron_can_access_team(uuid, boolean);
drop function if exists public.iron_join_creator();

-- Regras antigas de perfis: passam a viver nas funções do servidor.
drop trigger if exists profile_guard on public.profiles;
drop function if exists public.profile_guard();
drop policy if exists profile_select on public.profiles;
drop policy if exists profile_update on public.profiles;
drop policy if exists audit_select on public.audit_logs;
drop function if exists public.is_staff();
drop function if exists public.is_active();

-- 1. Tipos.
alter type public.iron_role rename to iron_role_legacy;
create type public.iron_role as enum ('admin_geral', 'tecnico', 'estudante');
create type public.iron_team_status as enum ('active', 'suspended');

-- Conversão dos papéis antigos (spec §5 "Contas existentes"):
-- owner → admin_geral protegido; admin → admin_geral; demais → bloqueados até a
-- Administração geral atribuir equipe e papel.
create function public.iron_map_legacy_role(p_old text)
returns table (role public.iron_role, active boolean, protected boolean)
language sql immutable set search_path = '' as $$
  select case when p_old in ('owner', 'admin') then 'admin_geral'::public.iron_role
              else 'estudante'::public.iron_role end,
         p_old in ('owner', 'admin'),
         p_old = 'owner';
$$;

-- 2. Equipes.
create table public.iron_teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(btrim(name)) between 2 and 120),
  ftc_number integer not null unique check (ftc_number > 0),
  institution text not null check (length(btrim(institution)) between 1 and 200),
  city text not null check (length(btrim(city)) between 1 and 120),
  seat_limit integer not null default 0 check (seat_limit between 0 and 200),
  status public.iron_team_status not null default 'active',
  approved_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
alter table public.iron_teams enable row level security;

-- 3. Perfis.
alter table public.profiles
  add column team_id uuid references public.iron_teams (id) on delete restrict,
  add column protected boolean not null default false,
  add column new_role public.iron_role;

update public.profiles p set
  new_role = (select m.role from public.iron_map_legacy_role(p.role::text) m),
  active = p.active and (select m.active from public.iron_map_legacy_role(p.role::text) m),
  protected = (select m.protected from public.iron_map_legacy_role(p.role::text) m);

alter table public.profiles drop column role;
alter table public.profiles rename column new_role to role;
alter table public.profiles alter column role set not null, alter column role set default 'estudante';
drop type public.iron_role_legacy;

alter table public.profiles add constraint iron_profiles_role_team check (
  (role = 'admin_geral' and team_id is null)
  or (role <> 'admin_geral' and (team_id is not null or active = false))
);
create unique index iron_one_tecnico_per_team on public.profiles (team_id) where role = 'tecnico' and active;
create index iron_profiles_team_idx on public.profiles (team_id);

alter table public.audit_logs add column team_id uuid references public.iron_teams (id) on delete set null;
create index iron_audit_team_idx on public.audit_logs (team_id, created_at desc);

-- 4. Banco fechado: o app só chama funções (spec §7 "Permissões no banco").
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;

commit;
