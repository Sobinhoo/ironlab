-- IRONLab 0.32 — pedido de adesão público.
-- Campos: docs/termos/formulario-de-adesao.md. A validação de formato fica em
-- supabase/functions/_shared/teamRequest.ts; aqui ficam as garantias finais.
begin;

create type public.iron_request_status as enum ('pending', 'approved', 'rejected');

create table public.iron_team_requests (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  -- Etapa 1 — Equipe
  team_name text not null check (length(btrim(team_name)) between 2 and 120),
  ftc_number integer not null check (ftc_number > 0),
  season text not null check (season ~ '^\d{4}-\d{4}$'),
  founded_year integer not null check (founded_year between 2005 and 2100),
  institution text not null check (length(btrim(institution)) between 1 and 200),
  institution_type text not null check (institution_type in
    ('escola_publica', 'escola_privada', 'instituto_federal', 'universidade', 'ong', 'independente', 'outro')),
  city text not null check (length(btrim(city)) between 1 and 120),
  state text not null check (state ~ '^[A-Z]{2}$'),
  expected_students integer not null check (expected_students between 1 and 200),
  student_age_bands text[] not null check (cardinality(student_age_bands) between 1 and 3
    and student_age_bands <@ array['menor_16', '16_17', '18_mais']),
  -- Etapa 2 — Responsável
  contact_name text not null check (length(btrim(contact_name)) between 3 and 120),
  contact_email text not null check (contact_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' and length(contact_email) <= 254),
  contact_phone text not null check (contact_phone ~ '^\d{10,13}$'),
  contact_relation text not null check (contact_relation in
    ('professor', 'mentor', 'coordenador', 'responsavel_integrante', 'outro')),
  contact_relation_other text check (length(contact_relation_other) <= 120),
  institution_authorized text not null check (institution_authorized in ('sim', 'nao', 'nao_se_aplica')),
  -- Etapa 3 — Uso
  intended_use text not null check (length(btrim(intended_use)) between 20 and 1000),
  hardware text[] not null default '{}' check (hardware <@ array['control_hub', 'expansion_hub', 'servo_hub']),
  hardware_other text check (length(hardware_other) <= 200),
  how_found text check (length(how_found) <= 200),
  message text check (length(message) <= 1000),
  -- Etapa 4 — Termos e declarações (prova do aceite)
  terms_versions uuid[] not null,
  declarations jsonb not null check (jsonb_typeof(declarations) = 'array'),
  accepted_at timestamptz not null default now(),
  ip_hash text not null,
  -- Análise
  status public.iron_request_status not null default 'pending',
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  review_note text check (length(review_note) <= 1000),
  approved_team_id uuid references public.iron_teams (id) on delete set null
);
create index iron_team_requests_status_idx on public.iron_team_requests (status, created_at);
create index iron_team_requests_email_idx on public.iron_team_requests (contact_email, created_at);
create index iron_team_requests_ip_idx on public.iron_team_requests (ip_hash, created_at);
alter table public.iron_team_requests enable row level security;

-- Chamada só pela Edge Function submit-team-request (service role), depois do
-- captcha e da validação de formato. Casos de abuso ou repetição são ignorados
-- em silêncio para não revelar se um e-mail ou equipe já existe.
create function public.iron_svc_submit_team_request(p jsonb, p_ip_hash text)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_email text := lower(btrim(p ->> 'contact_email'));
  v_ftc integer := (p ->> 'ftc_number')::integer;
  v_terms uuid[] := array(select jsonb_array_elements_text(coalesce(p -> 'terms_versions', '[]'::jsonb))::uuid);
begin
  if array(select unnest(v_terms) order by 1) is distinct from
     array(select id from public.iron_terms_versions where active order by 1) then
    raise exception 'Os termos foram atualizados. Recarregue a página e aceite a versão atual.' using errcode = 'P0001';
  end if;

  if exists (select 1 from auth.users u where lower(u.email) = v_email)
     or exists (select 1 from public.iron_team_requests r
                where r.status = 'pending' and (r.contact_email = v_email or r.ftc_number = v_ftc))
     or exists (select 1 from public.iron_teams t where t.ftc_number = v_ftc)
     or (select count(*) from public.iron_team_requests r
         where r.ip_hash = p_ip_hash and r.created_at > now() - interval '1 hour') >= 3
     or (select count(*) from public.iron_team_requests r
         where r.contact_email = v_email and r.created_at > now() - interval '24 hours') >= 3 then
    return;
  end if;

  insert into public.iron_team_requests (
    team_name, ftc_number, season, founded_year, institution, institution_type, city, state,
    expected_students, student_age_bands, contact_name, contact_email, contact_phone,
    contact_relation, contact_relation_other, institution_authorized, intended_use, hardware,
    hardware_other, how_found, message, terms_versions, declarations, ip_hash)
  values (
    btrim(p ->> 'team_name'), v_ftc, p ->> 'season', (p ->> 'founded_year')::integer,
    btrim(p ->> 'institution'), p ->> 'institution_type', btrim(p ->> 'city'), p ->> 'state',
    (p ->> 'expected_students')::integer,
    array(select jsonb_array_elements_text(p -> 'student_age_bands')),
    btrim(p ->> 'contact_name'), v_email, p ->> 'contact_phone',
    p ->> 'contact_relation', nullif(btrim(p ->> 'contact_relation_other'), ''), p ->> 'institution_authorized',
    btrim(p ->> 'intended_use'),
    array(select jsonb_array_elements_text(coalesce(p -> 'hardware', '[]'::jsonb))),
    nullif(btrim(p ->> 'hardware_other'), ''), nullif(btrim(p ->> 'how_found'), ''),
    nullif(btrim(p ->> 'message'), ''), v_terms, p -> 'declarations', p_ip_hash);
end $$;

revoke execute on function public.iron_svc_submit_team_request(jsonb, text) from public, anon, authenticated;
grant execute on function public.iron_svc_submit_team_request(jsonb, text) to service_role;

commit;
