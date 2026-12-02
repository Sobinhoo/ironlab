-- Migração base: reproduz o estado de produção em 2026-12-02 (projeto sem histórico de
-- migrações; aplicado à mão pelo SQL Editor). Conteúdo, nesta ordem:
--   supabase/schema.sql (v0.28), 20261023_fix_profile_guard_auth_deletion.sql,
--   20261023_iron_cloud_foundation.sql e 20261024_iron_atomic_project_saves.sql (branch roadmap).
-- NÃO inclui grants.sql: produção não tem grants a anon/authenticated.

-- ===== schema.sql =====
-- IRONLab v0.28: execute in Supabase SQL editor (new project).
create type public.iron_role as enum ('owner','admin','mentor','member','viewer');
create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null check(length(trim(display_name)) between 1 and 120),
 role public.iron_role not null default 'member',
 active boolean not null default true,
 created_at timestamptz not null default now()
);
create table public.audit_logs (
 id bigint generated always as identity primary key,
 actor_id uuid references auth.users(id) on delete set null,
 target_id uuid,
 action text not null,
 before_state jsonb,
 after_state jsonb,
 created_at timestamptz not null default now()
);
create or replace function public.is_staff() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles where id=(select auth.uid()) and active and role in ('owner','admin'));
$$;
create or replace function public.is_active() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.profiles where id=(select auth.uid()) and active);
$$;
create or replace function public.profile_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare actor_role public.iron_role;
begin
 if tg_op='DELETE' then raise exception 'Profiles cannot be deleted'; end if;
 if tg_op='UPDATE' then
  select role into actor_role from public.profiles where id=auth.uid() and active;
  if old.role='owner' or new.role='owner' then raise exception 'Owner role is protected'; end if;
  if actor_role is distinct from 'owner' and actor_role is distinct from 'admin' then raise exception 'Not authorized'; end if;
  if old.id is distinct from new.id or old.created_at is distinct from new.created_at then raise exception 'Immutable fields'; end if;
  if old.id=auth.uid() and (new.active=false or new.role<>old.role) then raise exception 'Cannot suspend or demote yourself'; end if;
  insert into public.audit_logs(actor_id,target_id,action,before_state,after_state) values(auth.uid(),old.id,'profile.update',to_jsonb(old),to_jsonb(new));
 end if;
 return new;
end;$$;
create trigger profile_guard before update or delete on public.profiles for each row execute function public.profile_guard();
alter table public.profiles enable row level security;
alter table public.audit_logs enable row level security;
create policy profile_select on public.profiles for select to authenticated using (id=(select auth.uid()) or public.is_staff());
create policy profile_update on public.profiles for update to authenticated using (public.is_staff() and role<>'owner') with check (public.is_staff() and role<>'owner');
create policy audit_select on public.audit_logs for select to authenticated using (public.is_staff());
-- Never allow direct client INSERT into profiles or audit_logs. Create users via a trusted Edge Function.
-- Bootstrap owner only from SQL editor after creating the first Auth user:
-- insert into public.profiles(id,display_name,role) values ('AUTH_USER_UUID','Administrador principal','owner');

-- ===== 20261023_fix_profile_guard_auth_deletion.sql =====
-- IRONLab: allow Auth user deletion to cascade into profiles safely.
-- Direct profile deletion remains blocked while its auth.users parent exists.
-- Apply to Supabase SQL Editor or via your migration deployment process.
CREATE OR REPLACE FUNCTION public.profile_guard()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE
  actor_role public.iron_role;
BEGIN
  IF TG_OP = 'DELETE' THEN
    -- When auth.users is deleted, its FK ON DELETE CASCADE removes the
    -- related profile. At this point the parent auth.users row is gone.
    -- Direct attempts to delete an existing user's profile remain forbidden.
    IF EXISTS (SELECT 1 FROM auth.users WHERE id = OLD.id) THEN
      RAISE EXCEPTION 'Profiles cannot be deleted directly';
    END IF;
    RETURN OLD;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    SELECT role INTO actor_role
    FROM public.profiles
    WHERE id = auth.uid() AND active;

    IF OLD.role = 'owner' OR NEW.role = 'owner' THEN
      RAISE EXCEPTION 'Owner role is protected';
    END IF;
    IF actor_role IS DISTINCT FROM 'owner'
       AND actor_role IS DISTINCT FROM 'admin' THEN
      RAISE EXCEPTION 'Not authorized';
    END IF;
    IF OLD.id IS DISTINCT FROM NEW.id
       OR OLD.created_at IS DISTINCT FROM NEW.created_at THEN
      RAISE EXCEPTION 'Immutable fields';
    END IF;
    IF OLD.id = auth.uid()
       AND (NEW.active = false OR NEW.role <> OLD.role) THEN
      RAISE EXCEPTION 'Cannot suspend or demote yourself';
    END IF;

    INSERT INTO public.audit_logs
      (actor_id, target_id, action, before_state, after_state)
    VALUES
      (auth.uid(), OLD.id, 'profile.update', to_jsonb(OLD), to_jsonb(NEW));
  END IF;

  RETURN NEW;
END;
$function$;

-- ===== 20261023_iron_cloud_foundation.sql =====
-- IRONLab cloud workspace foundation. Run only after reviewing in staging.
CREATE TABLE IF NOT EXISTS public.iron_teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 2 AND 120),
  created_by uuid NOT NULL REFERENCES auth.users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS public.iron_team_members (
  team_id uuid NOT NULL REFERENCES public.iron_teams(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('admin','mentor','member','viewer')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (team_id,user_id)
);
CREATE TABLE IF NOT EXISTS public.iron_projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.iron_teams(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (length(btrim(name)) BETWEEN 1 AND 120),
  document jsonb NOT NULL CHECK (jsonb_typeof(document) = 'object'),
  revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS iron_projects_team_idx ON public.iron_projects(team_id,updated_at DESC);
CREATE TABLE IF NOT EXISTS public.iron_project_revisions (
  project_id uuid NOT NULL REFERENCES public.iron_projects(id) ON DELETE CASCADE,
  revision bigint NOT NULL,
  document jsonb NOT NULL,
  saved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  saved_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(project_id,revision)
);
-- Membership checks run as definer to avoid recursive membership RLS.
CREATE OR REPLACE FUNCTION public.iron_can_access_team(p_team uuid, p_write boolean DEFAULT false)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
 SELECT EXISTS (
  SELECT 1 FROM public.iron_teams t
  JOIN public.profiles p ON p.id = auth.uid() AND p.active
  WHERE t.id = p_team AND (
    t.created_by = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.iron_team_members m
      WHERE m.team_id=t.id AND m.user_id=auth.uid()
        AND (NOT p_write OR m.role IN ('admin','mentor'))
    )
  )
 )
$$;
REVOKE ALL ON FUNCTION public.iron_can_access_team(uuid,boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.iron_can_access_team(uuid,boolean) TO authenticated;
CREATE OR REPLACE FUNCTION public.iron_join_creator()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
 INSERT INTO public.iron_team_members(team_id,user_id,role)
 VALUES (NEW.id,NEW.created_by,'admin');
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS iron_team_creator ON public.iron_teams;
CREATE TRIGGER iron_team_creator AFTER INSERT ON public.iron_teams
FOR EACH ROW EXECUTE FUNCTION public.iron_join_creator();

ALTER TABLE public.iron_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.iron_team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.iron_projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.iron_project_revisions ENABLE ROW LEVEL SECURITY;
CREATE POLICY iron_team_read ON public.iron_teams FOR SELECT TO authenticated USING (public.iron_can_access_team(id));
CREATE POLICY iron_team_create ON public.iron_teams FOR INSERT TO authenticated
 WITH CHECK (created_by = auth.uid() AND EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND active));
CREATE POLICY iron_member_read ON public.iron_team_members FOR SELECT TO authenticated USING (public.iron_can_access_team(team_id));
CREATE POLICY iron_project_read ON public.iron_projects FOR SELECT TO authenticated USING (public.iron_can_access_team(team_id));
CREATE POLICY iron_project_create ON public.iron_projects FOR INSERT TO authenticated
 WITH CHECK (public.iron_can_access_team(team_id,true) AND updated_by=auth.uid());
CREATE POLICY iron_project_edit ON public.iron_projects FOR UPDATE TO authenticated
 USING (public.iron_can_access_team(team_id,true))
 WITH CHECK (public.iron_can_access_team(team_id,true) AND updated_by=auth.uid());
CREATE POLICY iron_revision_read ON public.iron_project_revisions FOR SELECT TO authenticated
 USING (EXISTS (SELECT 1 FROM public.iron_projects p WHERE p.id=project_id AND public.iron_can_access_team(p.team_id)));
-- Revision writes should be implemented by a dedicated transactional RPC,
-- not directly from clients. No INSERT/UPDATE/DELETE policies intentionally.

-- ===== 20261024_iron_atomic_project_saves.sql =====
-- Atomic revision history and compare-and-swap project saves.
-- Apply after 20261023_iron_cloud_foundation.sql.
DROP POLICY IF EXISTS iron_project_edit ON public.iron_projects;
REVOKE UPDATE ON public.iron_projects FROM anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.iron_project_revisions FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.iron_save_project(
  p_project_id uuid,
  p_expected_revision bigint,
  p_document jsonb,
  p_name text
) RETURNS public.iron_projects
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  current_project public.iron_projects;
  updated_project public.iron_projects;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='28000'; END IF;
  IF jsonb_typeof(p_document) IS DISTINCT FROM 'object' OR
     octet_length(p_document::text) > 2097152 THEN
    RAISE EXCEPTION 'Invalid project document';
  END IF;
  IF p_name IS NULL OR length(btrim(p_name)) NOT BETWEEN 1 AND 120 THEN
    RAISE EXCEPTION 'Invalid project name';
  END IF;
  SELECT * INTO current_project FROM public.iron_projects WHERE id=p_project_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Project not found' USING ERRCODE='P0002'; END IF;
  IF NOT public.iron_can_access_team(current_project.team_id,true) THEN
    RAISE EXCEPTION 'Permission denied' USING ERRCODE='42501';
  END IF;
  IF current_project.revision <> p_expected_revision THEN
    RAISE EXCEPTION 'Revision conflict' USING ERRCODE='40001';
  END IF;
  INSERT INTO public.iron_project_revisions(project_id,revision,document,saved_by)
  VALUES (current_project.id,current_project.revision,current_project.document,auth.uid());
  UPDATE public.iron_projects
    SET document=p_document,name=btrim(p_name),revision=revision+1,
        updated_by=auth.uid(),updated_at=now()
    WHERE id=p_project_id
    RETURNING * INTO updated_project;
  RETURN updated_project;
END $$;
REVOKE ALL ON FUNCTION public.iron_save_project(uuid,bigint,jsonb,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.iron_save_project(uuid,bigint,jsonb,text) TO authenticated;

-- Only authorized writers can create a project. Creation is covered by RLS.
-- Existing revision history remains read-only to clients.
