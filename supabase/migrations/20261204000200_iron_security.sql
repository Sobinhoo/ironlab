-- IRONLab 0.40 — segurança da conta.
-- 1. Dispositivos: cada aparelho que entra numa conta fica registrado e ligado à
--    sessão do login (claim session_id, assinada pelo Supabase Auth). Há limite
--    de aparelhos por conta (padrão 3; a Administração muda por equipe) e a
--    Administração pode exigir que toda chamada venha de um aparelho registrado.
-- 2. Verificação em duas etapas (TOTP): com o fator ativado, o servidor só aceita
--    sessões confirmadas pelo código (aal2), também nas Edge Functions.
-- 3. Histórico de acessos e eventos de segurança para a própria pessoa e, por
--    equipe, para a Administração geral.
begin;

-- ---------- Configurações gerais ----------
create table public.iron_settings (
  id boolean primary key default true check (id),
  require_device boolean not null default false,
  default_device_limit smallint not null default 3 check (default_device_limit between 1 and 20),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);
insert into public.iron_settings default values;
alter table public.iron_settings enable row level security;

alter table public.iron_teams add column device_limit smallint check (device_limit between 1 and 20);

-- ---------- Dispositivos ----------
create table public.iron_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  -- SHA-256 do segredo aleatório guardado no aparelho (o segredo em si nunca é gravado).
  key_hash text not null check (key_hash ~ '^[0-9a-f]{64}$'),
  label text not null check (length(label) between 1 and 80),
  app text not null check (app in ('web', 'desktop', 'pwa')),
  user_agent text,
  first_ip inet,
  last_ip inet,
  -- Sessão do Supabase Auth em uso agora neste aparelho.
  session_id uuid,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_by uuid references auth.users (id) on delete set null,
  unique (user_id, key_hash)
);
create unique index iron_devices_session_key on public.iron_devices (session_id) where session_id is not null;
create index iron_devices_user_idx on public.iron_devices (user_id, last_seen_at desc);
alter table public.iron_devices enable row level security;

-- Todas as sessões que já passaram por cada aparelho (cada login gera uma sessão nova).
create table public.iron_device_sessions (
  session_id uuid primary key,
  device_id uuid not null references public.iron_devices (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index iron_device_sessions_device_idx on public.iron_device_sessions (device_id);
alter table public.iron_device_sessions enable row level security;

alter table public.iron_access_log add column session_id uuid;
create index iron_access_log_session_idx on public.iron_access_log (session_id) where session_id is not null;

revoke all on table public.iron_settings, public.iron_devices, public.iron_device_sessions from public, anon, authenticated;

-- ---------- Funções internas ----------
-- Sessão do Supabase Auth de quem chama (claim session_id do JWT).
create function public.iron_session_id()
returns uuid language plpgsql stable set search_path = '' as $$
begin
  return nullif(auth.jwt() ->> 'session_id', '')::uuid;
exception when others then
  return null;
end $$;

create function public.iron_mfa_enabled(p_uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from auth.mfa_factors f where f.user_id = p_uid and f.status::text = 'verified');
$$;

create function public.iron_device_limit(p_team uuid)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce((select t.device_limit from public.iron_teams t where t.id = p_team),
                  (select s.default_device_limit from public.iron_settings s))::integer;
$$;

-- Rede aproximada (sem o fim do endereço) para a Administração, sem expor o IP inteiro.
create function public.iron_mask_ip(p_ip inet)
returns text language sql immutable set search_path = '' as $$
  select case
    when p_ip is null then null
    when family(p_ip) = 4 then regexp_replace(host(p_ip), '\.[0-9]+$', '.*')
    else host(network(set_masklen(p_ip, 48))) || '/48'
  end;
$$;

-- Conta, equipe, papel, termos e verificação em duas etapas (sem exigir aparelho).
create function public.iron_require_account(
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
  if coalesce(auth.jwt() ->> 'aal', 'aal1') <> 'aal2' and public.iron_mfa_enabled(v_uid) then
    raise exception 'Confirme o código da verificação em duas etapas para continuar.'
      using errcode = '42501', hint = 'mfa_required';
  end if;
  return v_profile;
end $$;

-- Porta de entrada de toda função do app: conta (acima) e aparelho.
-- Aparelho desconectado é sempre recusado; aparelho não registrado (versões
-- antigas do app) só é recusado quando a Administração exige o registro.
create or replace function public.iron_require(
  p_roles public.iron_role[] default null,
  p_allow_pending_terms boolean default false
) returns public.profiles language plpgsql stable security definer set search_path = '' as $$
declare
  v_profile public.profiles := public.iron_require_account(p_roles, p_allow_pending_terms);
  v_session uuid := public.iron_session_id();
  v_revoked timestamptz;
begin
  select d.revoked_at into v_revoked
    from public.iron_devices d
   where d.session_id = v_session and d.user_id = v_profile.id;
  if found then
    if v_revoked is not null then
      raise exception 'Este dispositivo foi desconectado da sua conta. Entre novamente.'
        using errcode = '42501', hint = 'device_revoked';
    end if;
  elsif (select s.require_device from public.iron_settings s) then
    raise exception 'Este dispositivo não está registrado na sua conta. Atualize o IRONLab e entre novamente.'
      using errcode = '42501', hint = 'device_required';
  end if;
  return v_profile;
end $$;

-- Aparelhos ativos (não desconectados) de uma conta.
create function public.iron_devices_json(p_user uuid, p_session uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', d.id, 'label', d.label, 'app', d.app, 'created_at', d.created_at,
      'last_seen_at', d.last_seen_at, 'ip', host(d.last_ip),
      'current', p_session is not null and d.session_id is not distinct from p_session,
      'active', d.last_seen_at > now() - interval '30 days')
    order by d.last_seen_at desc), '[]'::jsonb)
  from public.iron_devices d
  where d.user_id = p_user and d.revoked_at is null;
$$;

-- Desconecta um aparelho e encerra as sessões dele no Supabase Auth.
create function public.iron_revoke_device_row(p_device uuid, p_by uuid)
returns public.iron_devices language plpgsql volatile security definer set search_path = '' as $$
declare
  v_device public.iron_devices;
begin
  update public.iron_devices set revoked_at = now(), revoked_by = p_by
   where id = p_device and revoked_at is null
  returning * into v_device;
  if v_device.id is null then
    raise exception 'Dispositivo não encontrado ou já desconectado.' using errcode = 'P0001';
  end if;
  delete from auth.sessions s
   where s.user_id = v_device.user_id
     and s.id in (select ds.session_id from public.iron_device_sessions ds where ds.device_id = v_device.id);
  return v_device;
end $$;

-- ---------- Funções do app (pessoa logada) ----------
-- Registra o aparelho na sessão atual e confere o limite. Chamada ao entrar e
-- periodicamente enquanto o app está aberto (atualiza "visto por último").
create function public.iron_device_checkin(p_key text, p_label text, p_app text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me public.profiles := public.iron_require_account(null, true);
  v_session uuid := public.iron_session_id();
  v_key_hash text;
  v_label text := left(btrim(regexp_replace(coalesce(p_label, ''), '[[:cntrl:]]+', ' ', 'g')), 80);
  v_app text := case when p_app in ('web', 'desktop', 'pwa') then p_app else 'web' end;
  v_ip inet := public.iron_request_ip();
  v_ua text := nullif(left(coalesce(nullif(current_setting('request.headers', true), '')::json ->> 'user-agent', ''), 300), '');
  v_limit integer := public.iron_device_limit(v_me.team_id);
  v_device public.iron_devices;
  v_others integer;
begin
  if p_key is null or p_key !~ '^[A-Za-z0-9_-]{32,128}$' then
    raise exception 'Identificador de dispositivo inválido.' using errcode = 'P0001';
  end if;
  if v_session is null then
    raise exception 'Sessão sem identificador. Entre novamente.' using errcode = '42501';
  end if;
  if v_label = '' then
    v_label := 'Dispositivo';
  end if;
  v_key_hash := encode(extensions.digest(p_key, 'sha256'), 'hex');

  -- Um registro por vez por conta: dois aparelhos novos ao mesmo tempo não furam o limite.
  perform 1 from public.profiles where id = v_me.id for update;
  select * into v_device from public.iron_devices where user_id = v_me.id and key_hash = v_key_hash;

  if v_device.id is not null and v_device.session_id = v_session then
    if v_device.revoked_at is not null then
      return jsonb_build_object('status', 'revoked');
    end if;
    update public.iron_devices
       set last_seen_at = now(), last_ip = coalesce(v_ip, last_ip), user_agent = coalesce(v_ua, user_agent),
           label = v_label, app = v_app
     where id = v_device.id;
    return jsonb_build_object('status', 'ok', 'device_id', v_device.id, 'limit', v_limit);
  end if;

  -- Aparelho novo, novo login no mesmo aparelho ou volta depois de desconectado.
  select count(*) into v_others
    from public.iron_devices d
   where d.user_id = v_me.id and d.revoked_at is null
     and d.last_seen_at > now() - interval '30 days'
     and d.id is distinct from v_device.id;
  if v_others >= v_limit then
    perform public.iron_audit(v_me.id, v_me.id, v_me.team_id, 'device.refused', null,
      jsonb_build_object('label', v_label, 'app', v_app, 'limit', v_limit));
    return jsonb_build_object('status', 'limit', 'limit', v_limit,
                              'devices', public.iron_devices_json(v_me.id, v_session));
  end if;

  -- Uma sessão pertence a um único aparelho.
  update public.iron_devices set session_id = null
   where session_id = v_session and id is distinct from v_device.id;

  if v_device.id is not null then
    update public.iron_devices
       set session_id = v_session, revoked_at = null, revoked_by = null, last_seen_at = now(),
           last_ip = coalesce(v_ip, last_ip), user_agent = coalesce(v_ua, user_agent), label = v_label, app = v_app
     where id = v_device.id;
  else
    insert into public.iron_devices (user_id, key_hash, label, app, user_agent, first_ip, last_ip, session_id)
    values (v_me.id, v_key_hash, v_label, v_app, v_ua, v_ip, v_ip, v_session)
    returning * into v_device;
    perform public.iron_audit(v_me.id, v_me.id, v_me.team_id, 'device.add', null,
      jsonb_build_object('label', v_label, 'app', v_app));
  end if;
  insert into public.iron_device_sessions (session_id, device_id) values (v_session, v_device.id)
  on conflict (session_id) do update set device_id = excluded.device_id;
  return jsonb_build_object('status', 'ok', 'device_id', v_device.id, 'limit', v_limit);
end $$;

-- Funciona também no aviso de limite (aparelho ainda não registrado).
create function public.iron_my_devices()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.profiles := public.iron_require_account(null, true);
begin
  return jsonb_build_object('limit', public.iron_device_limit(v_me.team_id),
                            'devices', public.iron_devices_json(v_me.id, public.iron_session_id()));
end $$;

create function public.iron_revoke_my_device(p_device uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me public.profiles := public.iron_require_account(null, true);
  v_device public.iron_devices;
begin
  if not exists (select 1 from public.iron_devices where id = p_device and user_id = v_me.id) then
    raise exception 'Dispositivo não encontrado.' using errcode = 'P0001';
  end if;
  v_device := public.iron_revoke_device_row(p_device, v_me.id);
  perform public.iron_audit(v_me.id, v_me.id, v_me.team_id, 'device.revoke',
    jsonb_build_object('label', v_device.label, 'app', v_device.app), null);
end $$;

create function public.iron_revoke_my_other_devices()
returns integer language plpgsql volatile security definer set search_path = '' as $$
declare
  v_me public.profiles := public.iron_require_account(null, true);
  v_session uuid := public.iron_session_id();
  v_id uuid;
  v_count integer := 0;
begin
  for v_id in
    select id from public.iron_devices
     where user_id = v_me.id and revoked_at is null and session_id is distinct from v_session
  loop
    perform public.iron_revoke_device_row(v_id, v_me.id);
    v_count := v_count + 1;
  end loop;
  if v_count > 0 then
    perform public.iron_audit(v_me.id, v_me.id, v_me.team_id, 'device.revoke_others', null,
      jsonb_build_object('count', v_count));
  end if;
  return v_count;
end $$;

-- "Sair" neste aparelho: libera a vaga dele (sem contar como desconexão na auditoria).
create function public.iron_device_signout()
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := auth.uid();
  v_session uuid := public.iron_session_id();
begin
  if v_uid is null or v_session is null then
    return;
  end if;
  update public.iron_devices set revoked_at = now(), revoked_by = v_uid
   where user_id = v_uid and session_id = v_session and revoked_at is null;
end $$;

-- Últimos acessos (90 dias) e eventos de segurança da própria conta.
create function public.iron_my_access_log()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_me public.profiles := public.iron_require_account(null, true);
  v_session uuid := public.iron_session_id();
begin
  return jsonb_build_object(
    'mfa', public.iron_mfa_enabled(v_me.id),
    'accesses', coalesce((
      select jsonb_agg(s.item order by s.at desc) from (
        select a.at, jsonb_build_object(
                 'at', a.at, 'ip', host(a.ip), 'user_agent', a.user_agent,
                 'device', d.label, 'app', d.app,
                 'current', v_session is not null and a.session_id = v_session) as item
          from public.iron_access_log a
          left join public.iron_device_sessions ds on ds.session_id = a.session_id
          left join public.iron_devices d on d.id = ds.device_id
         where a.user_id = v_me.id and a.at > now() - interval '90 days'
         order by a.at desc
         limit 60) s), '[]'::jsonb),
    'events', coalesce((
      select jsonb_agg(s.item order by s.created_at desc) from (
        select l.created_at, jsonb_build_object(
                 'at', l.created_at, 'action', l.action,
                 'by_self', l.actor_id is not distinct from v_me.id or l.actor_id is null,
                 'details', coalesce(l.after_state, l.before_state)) as item
          from public.audit_logs l
         where l.target_id = v_me.id and l.created_at > now() - interval '90 days'
           and (l.action like 'device.%' or l.action like 'mfa.%')
         order by l.created_at desc
         limit 40) s), '[]'::jsonb));
end $$;

-- Usada pelas Edge Functions com o JWT de quem chama: aplica as mesmas regras de
-- conta, verificação em duas etapas e aparelho das funções do app.
create function public.iron_session_check()
returns void language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.iron_require(null, true);
end $$;

-- iron_me: registra também a sessão no histórico e informa a verificação em duas etapas.
create or replace function public.iron_me()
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
  insert into public.iron_access_log (user_id, ip, user_agent, session_id)
  values (v_uid, public.iron_request_ip(), left(v_headers ->> 'user-agent', 300), public.iron_session_id());

  return jsonb_build_object(
    'profile', jsonb_build_object('id', v_profile.id, 'display_name', v_profile.display_name,
                                  'role', v_profile.role, 'active', v_profile.active,
                                  'protected', v_profile.protected),
    'team', case when v_profile.team_id is null then null else public.iron_team_json(v_profile.team_id) end,
    'pending_terms', coalesce((
      select jsonb_agg(jsonb_build_object('id', t.id, 'kind', t.kind, 'version', t.version, 'sha256', t.sha256))
      from public.iron_pending_terms(v_uid) t), '[]'::jsonb),
    'security', jsonb_build_object('mfa', public.iron_mfa_enabled(v_uid),
                                   'aal', coalesce(auth.jwt() ->> 'aal', 'aal1')));
end $$;

-- ---------- Auditoria da verificação em duas etapas ----------
-- Ativar e desativar acontecem no Supabase Auth; o gatilho registra na auditoria.
create function public.iron_on_mfa_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  begin
    if coalesce(current_setting('iron.mfa_reset', true), '') = 'on' then
      return null;
    end if;
    if tg_op = 'UPDATE' and new.status::text = 'verified' and old.status::text <> 'verified' then
      insert into public.audit_logs (actor_id, target_id, team_id, action, after_state)
      select null, p.id, p.team_id, 'mfa.enable', jsonb_build_object('type', new.factor_type::text)
        from public.profiles p where p.id = new.user_id;
    elsif tg_op = 'DELETE' and old.status::text = 'verified' then
      insert into public.audit_logs (actor_id, target_id, team_id, action, before_state)
      select null, p.id, p.team_id, 'mfa.disable', jsonb_build_object('type', old.factor_type::text)
        from public.profiles p where p.id = old.user_id;
    end if;
  exception when others then
    -- A auditoria nunca atrapalha o login nem a troca do fator.
    null;
  end;
  return null;
end $$;

create trigger iron_mfa_audit
after update or delete on auth.mfa_factors
for each row execute function public.iron_on_mfa_change();

-- ---------- Administração geral ----------
create function public.iron_admin_security_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_admin public.profiles := public.iron_require(array['admin_geral']::public.iron_role[]);
begin
  return jsonb_build_object(
    'settings', (select jsonb_build_object('require_device', s.require_device,
                                           'default_device_limit', s.default_device_limit,
                                           'updated_at', s.updated_at)
                   from public.iron_settings s),
    'current_device', exists (select 1 from public.iron_devices d
                               where d.session_id = public.iron_session_id() and d.revoked_at is null),
    -- Contas que entraram sem registrar o aparelho (versão antiga do app ou barradas pelo limite).
    'unregistered_7d', (select count(distinct a.user_id) from public.iron_access_log a
                         where a.at > now() - interval '7 days' and a.at < now() - interval '10 minutes'
                           and a.session_id is not null
                           and not exists (select 1 from public.iron_device_sessions ds
                                            where ds.session_id = a.session_id)),
    'teams', coalesce((
      select jsonb_agg(q.item order by q.name) from (
        select t.name, jsonb_build_object(
          'id', t.id, 'name', t.name, 'ftc_number', t.ftc_number, 'status', t.status,
          'device_limit', coalesce(t.device_limit, s.default_device_limit),
          'custom_limit', t.device_limit is not null,
          'members', (select count(*) from public.profiles p where p.team_id = t.id and p.active),
          'mfa', (select count(*) from public.profiles p
                   where p.team_id = t.id and p.active and public.iron_mfa_enabled(p.id)),
          'devices', (select count(*) from public.iron_devices d join public.profiles p on p.id = d.user_id
                       where p.team_id = t.id and d.revoked_at is null
                         and d.last_seen_at > now() - interval '30 days'),
          'at_limit', (select count(*) from public.profiles p
                        where p.team_id = t.id and p.active
                          and (select count(*) from public.iron_devices d
                                where d.user_id = p.id and d.revoked_at is null
                                  and d.last_seen_at > now() - interval '30 days')
                              >= coalesce(t.device_limit, s.default_device_limit)),
          'refused_30d', (select count(*) from public.audit_logs l
                           where l.team_id = t.id and l.action = 'device.refused'
                             and l.created_at > now() - interval '30 days'),
          'many_networks', (select count(*) from public.profiles p
                             where p.team_id = t.id and p.active
                               and (select count(distinct public.iron_mask_ip(a.ip)) from public.iron_access_log a
                                     where a.user_id = p.id and a.ip is not null
                                       and a.at > now() - interval '7 days') >= 5)) as item
        from public.iron_teams t cross join public.iron_settings s) q), '[]'::jsonb));
end $$;

create function public.iron_admin_team_devices(p_team uuid)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_admin public.profiles := public.iron_require(array['admin_geral']::public.iron_role[]);
  v_result jsonb;
begin
  select jsonb_build_object(
    'team', jsonb_build_object('id', t.id, 'name', t.name, 'ftc_number', t.ftc_number,
                               'seat_limit', t.seat_limit, 'status', t.status),
    'device_limit', coalesce(t.device_limit, s.default_device_limit),
    'custom_limit', t.device_limit,
    'default_limit', s.default_device_limit,
    'require_device', s.require_device,
    'members', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', p.id, 'display_name', p.display_name, 'role', p.role, 'active', p.active,
          'protected', p.protected, 'mfa', public.iron_mfa_enabled(p.id),
          'last_access', (select max(a.at) from public.iron_access_log a where a.user_id = p.id),
          'networks_7d', (select count(distinct public.iron_mask_ip(a.ip)) from public.iron_access_log a
                           where a.user_id = p.id and a.ip is not null and a.at > now() - interval '7 days'),
          'refused_30d', (select count(*) from public.audit_logs l
                           where l.target_id = p.id and l.action = 'device.refused'
                             and l.created_at > now() - interval '30 days'),
          'devices', coalesce((
            select jsonb_agg(jsonb_build_object(
                'id', d.id, 'label', d.label, 'app', d.app, 'created_at', d.created_at,
                'last_seen_at', d.last_seen_at, 'network', public.iron_mask_ip(d.last_ip),
                'active', d.last_seen_at > now() - interval '30 days')
              order by d.last_seen_at desc)
              from public.iron_devices d where d.user_id = p.id and d.revoked_at is null), '[]'::jsonb))
        order by p.role, p.display_name)
        from public.profiles p where p.team_id = t.id), '[]'::jsonb))
  into v_result
  from public.iron_teams t cross join public.iron_settings s
  where t.id = p_team;
  if v_result is null then
    raise exception 'Equipe não encontrada.' using errcode = 'P0001';
  end if;
  perform public.iron_audit(v_admin.id, null, p_team, 'admin.view_devices');
  return v_result;
end $$;

create function public.iron_admin_set_security(p_require_device boolean, p_default_limit integer)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_admin public.profiles := public.iron_require(array['admin_geral']::public.iron_role[]);
  v_before jsonb;
  v_after jsonb;
begin
  if p_require_device is null or p_default_limit is null or p_default_limit not between 1 and 20 then
    raise exception 'Limite de aparelhos inválido: use de 1 a 20.' using errcode = 'P0001';
  end if;
  -- Quem liga a exigência precisa estar num aparelho registrado (senão perderia o acesso).
  if p_require_device and not exists (
       select 1 from public.iron_devices d
        where d.session_id = public.iron_session_id() and d.user_id = v_admin.id and d.revoked_at is null) then
    raise exception 'Entre pela versão atual do IRONLab (aparelho registrado) antes de exigir o registro.'
      using errcode = 'P0001';
  end if;
  select jsonb_build_object('require_device', s.require_device, 'default_device_limit', s.default_device_limit)
    into v_before from public.iron_settings s where s.id for update;
  v_after := jsonb_build_object('require_device', p_require_device, 'default_device_limit', p_default_limit);
  if v_after is distinct from v_before then
    update public.iron_settings
       set require_device = p_require_device, default_device_limit = p_default_limit,
           updated_at = now(), updated_by = v_admin.id
     where id;
    perform public.iron_audit(v_admin.id, null, null, 'settings.security', v_before, v_after);
  end if;
  return v_after;
end $$;

-- Limite de aparelhos por conta numa equipe (null volta ao padrão geral).
create function public.iron_admin_set_device_limit(p_team uuid, p_limit integer)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_admin public.profiles := public.iron_require(array['admin_geral']::public.iron_role[]);
  v_before smallint;
begin
  if p_limit is not null and p_limit not between 1 and 20 then
    raise exception 'Limite de aparelhos inválido: use de 1 a 20.' using errcode = 'P0001';
  end if;
  select device_limit into v_before from public.iron_teams where id = p_team for update;
  if not found then
    raise exception 'Equipe não encontrada.' using errcode = 'P0001';
  end if;
  if v_before is not distinct from p_limit::smallint then
    return;
  end if;
  update public.iron_teams set device_limit = p_limit where id = p_team;
  perform public.iron_audit(v_admin.id, null, p_team, 'team.device_limit',
    jsonb_build_object('device_limit', v_before), jsonb_build_object('device_limit', p_limit));
end $$;

create function public.iron_admin_revoke_device(p_device uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_admin public.profiles := public.iron_require(array['admin_geral']::public.iron_role[]);
  v_device public.iron_devices;
  v_team uuid;
begin
  select p.team_id into v_team
    from public.iron_devices d join public.profiles p on p.id = d.user_id
   where d.id = p_device;
  if not found then
    raise exception 'Dispositivo não encontrado.' using errcode = 'P0001';
  end if;
  v_device := public.iron_revoke_device_row(p_device, v_admin.id);
  perform public.iron_audit(v_admin.id, v_device.user_id, v_team, 'device.revoke',
    jsonb_build_object('label', v_device.label, 'app', v_device.app), null);
end $$;

-- Quem perdeu o celular do autenticador: a Administração remove a verificação em
-- duas etapas da conta; a pessoa entra só com a senha e pode ativá-la de novo.
create function public.iron_admin_reset_mfa(p_user uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_admin public.profiles := public.iron_require(array['admin_geral']::public.iron_role[]);
  v_target public.profiles;
begin
  select * into v_target from public.profiles where id = p_user;
  if not found then
    raise exception 'Conta não encontrada.' using errcode = 'P0001';
  end if;
  if p_user = v_admin.id then
    raise exception 'Para a sua própria conta, use Minha conta → Verificação em duas etapas.' using errcode = '42501';
  end if;
  if v_target.protected then
    raise exception 'Conta protegida.' using errcode = '42501';
  end if;
  if not exists (select 1 from auth.mfa_factors f where f.user_id = p_user) then
    raise exception 'Esta conta não usa verificação em duas etapas.' using errcode = 'P0001';
  end if;
  perform set_config('iron.mfa_reset', 'on', true);
  delete from auth.mfa_factors where user_id = p_user;
  perform set_config('iron.mfa_reset', 'off', true);
  perform public.iron_audit(v_admin.id, p_user, v_target.team_id, 'mfa.reset');
end $$;

-- ---------- Retenção: aparelhos sem uso há 6 meses saem do registro ----------
create or replace function public.iron_purge_expired()
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_access integer;
  v_requests integer;
  v_invites integer;
  v_devices integer;
begin
  delete from public.iron_access_log where at < now() - interval '6 months';
  get diagnostics v_access = row_count;
  delete from public.iron_team_requests
   where status = 'rejected' and reviewed_at < now() - interval '12 months';
  get diagnostics v_requests = row_count;
  delete from public.iron_devices where coalesce(revoked_at, last_seen_at) < now() - interval '6 months';
  get diagnostics v_devices = row_count;

  create temp table iron_expired on commit drop as
    select p.id, p.team_id, p.display_name, p.role, u.email
    from public.profiles p join auth.users u on u.id = p.id
    where p.role <> 'admin_geral' and not p.protected
      and u.last_sign_in_at is null and u.created_at < now() - interval '7 days';
  insert into public.audit_logs (actor_id, target_id, team_id, action, before_state)
  select null, id, team_id, 'profile.invite_expired',
         jsonb_build_object('display_name', display_name, 'role', role, 'email', email)
  from iron_expired;
  delete from auth.users where id in (select id from iron_expired);
  get diagnostics v_invites = row_count;
  drop table iron_expired;

  return jsonb_build_object('access_log', v_access, 'rejected_requests', v_requests,
                            'expired_invites', v_invites, 'devices', v_devices);
end $$;

-- ---------- Privilégios ----------
revoke all on function public.iron_session_id() from public, anon, authenticated;
revoke all on function public.iron_mfa_enabled(uuid) from public, anon, authenticated;
revoke all on function public.iron_device_limit(uuid) from public, anon, authenticated;
revoke all on function public.iron_mask_ip(inet) from public, anon, authenticated;
revoke all on function public.iron_require_account(public.iron_role[], boolean) from public, anon, authenticated;
revoke all on function public.iron_devices_json(uuid, uuid) from public, anon, authenticated;
revoke all on function public.iron_revoke_device_row(uuid, uuid) from public, anon, authenticated;
revoke all on function public.iron_on_mfa_change() from public, anon, authenticated;
revoke all on function public.iron_purge_expired() from public, anon, authenticated;
grant execute on function public.iron_purge_expired() to service_role;

revoke all on function public.iron_device_checkin(text, text, text) from public, anon;
revoke all on function public.iron_my_devices() from public, anon;
revoke all on function public.iron_revoke_my_device(uuid) from public, anon;
revoke all on function public.iron_revoke_my_other_devices() from public, anon;
revoke all on function public.iron_device_signout() from public, anon;
revoke all on function public.iron_my_access_log() from public, anon;
revoke all on function public.iron_session_check() from public, anon;
revoke all on function public.iron_admin_security_overview() from public, anon;
revoke all on function public.iron_admin_team_devices(uuid) from public, anon;
revoke all on function public.iron_admin_set_security(boolean, integer) from public, anon;
revoke all on function public.iron_admin_set_device_limit(uuid, integer) from public, anon;
revoke all on function public.iron_admin_revoke_device(uuid) from public, anon;
revoke all on function public.iron_admin_reset_mfa(uuid) from public, anon;

grant execute on function public.iron_device_checkin(text, text, text) to authenticated;
grant execute on function public.iron_my_devices() to authenticated;
grant execute on function public.iron_revoke_my_device(uuid) to authenticated;
grant execute on function public.iron_revoke_my_other_devices() to authenticated;
grant execute on function public.iron_device_signout() to authenticated;
grant execute on function public.iron_my_access_log() to authenticated;
grant execute on function public.iron_session_check() to authenticated;
grant execute on function public.iron_admin_security_overview() to authenticated;
grant execute on function public.iron_admin_team_devices(uuid) to authenticated;
grant execute on function public.iron_admin_set_security(boolean, integer) to authenticated;
grant execute on function public.iron_admin_set_device_limit(uuid, integer) to authenticated;
grant execute on function public.iron_admin_revoke_device(uuid) to authenticated;
grant execute on function public.iron_admin_reset_mfa(uuid) to authenticated;

commit;
