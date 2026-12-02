-- IRONLab 0.32 — núcleo de autorização, iron_me, termos versionados e registro de acesso.
-- Spec §8 (regras comuns), §9.1 e docs/termos/README.md.
begin;

create extension if not exists pgcrypto with schema extensions;

create type public.iron_terms_kind as enum ('uso', 'privacidade', 'responsabilidade_tecnico');

create table public.iron_terms_versions (
  id uuid primary key default gen_random_uuid(),
  kind public.iron_terms_kind not null,
  version text not null check (length(btrim(version)) between 1 and 20),
  body_md text not null,
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  published_at timestamptz not null default now(),
  active boolean not null default false,
  unique (kind, version)
);
create unique index iron_terms_one_active on public.iron_terms_versions (kind) where active;
alter table public.iron_terms_versions enable row level security;

create table public.iron_terms_acceptances (
  user_id uuid not null references auth.users (id) on delete cascade,
  terms_version_id uuid not null references public.iron_terms_versions (id) on delete restrict,
  accepted_at timestamptz not null default now(),
  primary key (user_id, terms_version_id)
);
alter table public.iron_terms_acceptances enable row level security;

-- Marco Civil da Internet, art. 15: registros de acesso guardados por 6 meses.
create table public.iron_access_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  ip inet,
  user_agent text,
  at timestamptz not null default now()
);
create index iron_access_log_at_idx on public.iron_access_log (at);
create index iron_access_log_user_idx on public.iron_access_log (user_id, at desc);
alter table public.iron_access_log enable row level security;

-- Termos exigidos de cada papel.
create function public.iron_required_kinds(p_role public.iron_role)
returns public.iron_terms_kind[] language sql immutable set search_path = '' as $$
  select case p_role
    when 'tecnico' then array['uso', 'privacidade', 'responsabilidade_tecnico']::public.iron_terms_kind[]
    when 'estudante' then array['uso', 'privacidade']::public.iron_terms_kind[]
    else array[]::public.iron_terms_kind[]
  end;
$$;

create function public.iron_pending_terms(p_uid uuid)
returns setof public.iron_terms_versions language sql stable security definer set search_path = '' as $$
  select v.*
  from public.iron_terms_versions v
  join public.profiles p on p.id = p_uid
  where v.active
    and v.kind = any (public.iron_required_kinds(p.role))
    and not exists (select 1 from public.iron_terms_acceptances a
                    where a.user_id = p_uid and a.terms_version_id = v.id)
  order by v.kind;
$$;

-- Porta de entrada de toda função do app: confere conta, equipe, papel e termos.
create function public.iron_require(
  p_roles public.iron_role[] default null,
  p_allow_pending_terms boolean default false
) returns public.profiles language plpgsql stable security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
begin
  if v_uid is null then
    raise exception 'Sessão inválida. Entre novamente.' using errcode = '42501';
  end if;
  select * into v_profile from public.profiles where id = v_uid;
  if not found then
    raise exception 'Esta conta não tem um perfil autorizado no IRONLab.' using errcode = '42501';
  end if;
  if not v_profile.active then
    raise exception 'Seu acesso está suspenso. Fale com o técnico da sua equipe.' using errcode = '42501';
  end if;
  if v_profile.team_id is not null and exists (
       select 1 from public.iron_teams t where t.id = v_profile.team_id and t.status = 'suspended') then
    raise exception 'O acesso da sua equipe está suspenso.' using errcode = '42501';
  end if;
  if p_roles is not null and not (v_profile.role = any (p_roles)) then
    raise exception 'Sem permissão para esta ação.' using errcode = '42501';
  end if;
  if not p_allow_pending_terms and exists (select 1 from public.iron_pending_terms(v_uid)) then
    raise exception 'Aceite os termos pendentes para continuar.' using errcode = '42501';
  end if;
  return v_profile;
end $$;

-- IP de quem chama, a partir dos cabeçalhos repassados pelo PostgREST.
create function public.iron_request_ip()
returns inet language plpgsql stable set search_path = '' as $$
declare v_raw text;
begin
  v_raw := btrim(split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1));
  if v_raw = '' then return null; end if;
  return v_raw::inet;
exception when others then
  return null;
end $$;

create function public.iron_team_json(p_team uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', t.id, 'name', t.name, 'ftc_number', t.ftc_number, 'status', t.status,
    'seat_limit', t.seat_limit,
    'seats_used', (select count(*) from public.profiles p where p.team_id = t.id and p.role = 'estudante'))
  from public.iron_teams t where t.id = p_team;
$$;

-- Perfil, equipe e termos pendentes de quem chama. Não lança erro para conta
-- inativa ou equipe suspensa: o app mostra a mensagem adequada.
create function public.iron_me()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_profile public.profiles;
  v_headers json;
begin
  if v_uid is null then
    raise exception 'Sessão inválida. Entre novamente.' using errcode = '42501';
  end if;
  select * into v_profile from public.profiles where id = v_uid;
  if not found then
    raise exception 'Esta conta não tem um perfil autorizado no IRONLab.' using errcode = '42501';
  end if;

  v_headers := coalesce(nullif(current_setting('request.headers', true), '')::json, '{}'::json);
  insert into public.iron_access_log (user_id, ip, user_agent)
  values (v_uid, public.iron_request_ip(), left(v_headers ->> 'user-agent', 300));

  return jsonb_build_object(
    'profile', jsonb_build_object('id', v_profile.id, 'display_name', v_profile.display_name,
                                  'role', v_profile.role, 'active', v_profile.active,
                                  'protected', v_profile.protected),
    'team', case when v_profile.team_id is null then null else public.iron_team_json(v_profile.team_id) end,
    'pending_terms', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'kind', t.kind, 'version', t.version, 'sha256', t.sha256))
      from public.iron_pending_terms(v_uid) t), '[]'::jsonb));
end $$;

-- Termos em vigor (públicos: exibidos no formulário de adesão).
create function public.iron_active_terms()
returns setof jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'kind', kind, 'version', version, 'sha256', sha256, 'body_md', body_md)
  from public.iron_terms_versions where active order by kind;
$$;

create function public.iron_accept_terms(p_ids uuid[])
returns void language plpgsql volatile security definer set search_path = '' as $$
declare v_profile public.profiles;
begin
  v_profile := public.iron_require(null, true);
  if p_ids is null or cardinality(p_ids) = 0 or exists (
       select unnest(p_ids) except select id from public.iron_pending_terms(v_profile.id)) then
    raise exception 'Termo inválido ou não exigido para o seu papel.' using errcode = 'P0001';
  end if;
  insert into public.iron_terms_acceptances (user_id, terms_version_id)
  select v_profile.id, unnest(p_ids) on conflict do nothing;
  insert into public.audit_logs (actor_id, target_id, team_id, action, after_state)
  values (v_profile.id, v_profile.id, v_profile.team_id, 'terms.accept', jsonb_build_object('terms', p_ids));
end $$;

grant execute on function public.iron_me() to authenticated;
grant execute on function public.iron_accept_terms(uuid[]) to authenticated;
grant execute on function public.iron_active_terms() to anon, authenticated;

commit;
