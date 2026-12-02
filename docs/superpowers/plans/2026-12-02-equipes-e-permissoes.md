# Equipes e Permissões — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transformar o IRONLab em plataforma multi-equipe:
- Administração geral, um técnico por equipe e até X estudantes;
- pedido de adesão público com termos versionados;
- banco fechado, acessado só por funções do servidor.

**Architecture:**
- Toda regra de autorização vive em funções SQL `security definer`, testadas com pgTAP.
- As Edge Functions só fazem o que exige service role ou acesso público (Auth Admin, captcha) e delegam as regras a RPCs `iron_svc_*`, executáveis apenas pela service role.
- O app troca o acesso a tabelas por chamadas `/rest/v1/rpc/*`.

**Tech Stack:**
- Supabase: Postgres 15, PostgREST, Auth, Edge Functions (Deno), pg_cron, pgTAP via `supabase test db`.
- App: React 19, TypeScript 6, Vite 8, Vitest 5.
- Captcha: Cloudflare Turnstile.
- Markdown: `react-markdown@10.1.0` + `remark-gfm@4.0.1`.

**Spec:** `docs/superpowers/specs/2026-12-02-equipes-e-permissoes-design.md` (leia junto). Textos legais: `docs/termos/`.

## Global Constraints

- **Papéis:** `admin_geral`, `tecnico`, `estudante`. `role = 'admin_geral'` ⇔ `team_id is null`. No máximo um `tecnico` ativo por equipe.
- **Tabelas fechadas:** nenhum `grant` de tabela a `anon` ou `authenticated`. RLS ligada em todas as tabelas, sem políticas.
- **RPCs:**
  - `security definer`, `set search_path = ''` e nomes qualificados (`public.x`).
  - `grant execute` só para `authenticated`. Exceção: `iron_active_terms()`, também para `anon`.
  - `iron_svc_*`: `revoke execute ... from public, anon, authenticated` e `grant` só a `service_role`.
- **Erros de autorização** usam `raise exception using errcode = '42501'`. Erros de regra usam `errcode = 'P0001'`, com mensagem em português pronta para exibir.
- **Auditoria:** toda RPC que altera dados grava em `public.audit_logs` (`actor_id, target_id, team_id, action, before_state, after_state`).
- **Limites:**
  - `seat_limit` entre 0 e 200;
  - nome de equipe com 2 a 120 caracteres;
  - `expected_students` entre 1 e 200;
  - `intended_use` com 20 a 1000 caracteres;
  - `message` com até 1000 caracteres;
  - `how_found` com até 200 caracteres.
- **Retenção:**
  - registros de acesso: 6 meses;
  - pedidos recusados: 12 meses;
  - auditoria e aceites: 5 anos após o fim da relação (não purgar automaticamente nesta versão).
- **Termos exigidos por papel:**
  - `tecnico`: `uso`, `privacidade`, `responsabilidade_tecnico`;
  - `estudante`: `uso`, `privacidade`;
  - `admin_geral`: nenhum.
- **Acesso offline** continua em `OFFLINE_GRACE_MS = 7 dias`. Equipe suspensa, conta inativa ou termos pendentes impedem o modo offline.
- **Cadastro aberto desligado:** `[auth] enable_signup = false`. Contas só nascem por convite.
- **Textos de interface:** português do Brasil.
- **Versão do app:** `0.32.0`.

## Review Focus

1. **Dois convites simultâneos com uma vaga livre** → exatamente um sucesso; o outro recebe "Sua equipe não tem vagas livres". Teste: Task 6, `race-seats.test.ts`.
2. **Técnico que manda `team_id` de outra equipe** no corpo de `invite-member` → o valor é ignorado e o convite vai para a equipe do técnico. Teste: Task 6, pgTAP `svc_add_member_ignores_foreign_team`.
3. **Usuário com termos pendentes chamando RPCs** com o token direto, contornando a tela → `42501`. Teste: Task 3, `pending_terms_block_rpcs`.
4. **Conta antiga `member` após a migração** tenta entrar → "Seu acesso está suspenso"; nenhuma RPC de dados responde. Teste: Task 2, `legacy_member_inactive_without_team`.
5. **E-mail de pedido de adesão repetido ou já cadastrado** → mesma resposta genérica 200, sem pedido duplicado. Teste: Task 4, `submit_duplicate_email_is_silent`.

---

## Estrutura de arquivos

```
supabase/
  config.toml                                   (novo; supabase init + enable_signup=false, pg_cron)
  migrations/20261203000000_iron_teams_roles.sql       Task 2
  migrations/20261203000100_iron_core_terms.sql        Task 3
  migrations/20261203000200_iron_team_requests.sql     Task 4
  migrations/20261203000300_iron_admin.sql             Task 5
  migrations/20261203000400_iron_team_members.sql      Task 6
  migrations/20261203000500_iron_retention.sql         Task 8
  migrations/20261203000600_iron_terms_v1.sql          Task 9 (gerado)
  tests/000_helpers.sql  tests/0NN_*.test.sql          pgTAP
  functions/_shared/http.ts                     cors, json(), getCaller()
  functions/_shared/teamRequest.ts              validação pura do pedido (também usada pelo app)
  functions/submit-team-request/index.ts        Task 4
  functions/approve-team-request/index.ts       Task 7
  functions/invite-member/index.ts              Task 7 (reescrita)
  functions/delete-member/index.ts              Task 7 (reescrita)
scripts/build-terms-migration.mjs               Task 9
tests/integration/race-seats.test.ts            Task 6
src/auth/authApi.ts                             Task 10 (tipos + rpc)
src/auth/teamApi.ts  src/auth/adminApi.ts       Task 10
src/auth/session.ts  AuthGate.tsx  AuthContext.ts  Task 11
src/auth/TermsScreen.tsx  src/auth/TermsMarkdown.tsx   Task 11
src/auth/request/RequestAccessForm.tsx  requestDraft.ts  Turnstile.tsx  Task 12
src/auth/TeamDialog.tsx                         Task 13 (substitui MembersDialog.tsx)
src/admin/AdminPanel.tsx  RequestsTab.tsx  TeamsTab.tsx  AuditTab.tsx  Task 14
src/utils/projectStorage.ts                     Task 15
docs/equipes/*.md  docs/user-management.md  docs/autenticacao.md  CHANGELOG.md  Task 16
```

---

### Task 1: Ambiente Supabase local, pgTAP e CI

**Files:**
- Create: `supabase/config.toml`, `supabase/tests/000_helpers.sql`, `supabase/tests/001_smoke.test.sql`
- Modify: `.github/workflows/ci.yml`, `package.json` (scripts)
- Delete: `supabase/schema.sql` e `supabase/grants.sql`. O conteúdo vira a migração base `supabase/migrations/20261001000000_base.sql`, que precisa reproduzir **o que está em produção** (inspecionado em 2026-12-02, projeto `avdlxtbbswwkoywsldcm`, sem histórico de migrações):
  - `schema.sql`;
  - as migrações `20261023_iron_cloud_foundation.sql` e `20261024_iron_atomic_project_saves.sql` da branch `origin/feature/ironlab-roadmap-foundations`, que já estão aplicadas;
  - `20261023_fix_profile_guard_auth_deletion.sql`.

  **Não** inclui `grants.sql`: em produção não há nenhum grant a `anon` ou `authenticated`.

  Estado de produção:
  - tabelas `profiles`, `audit_logs`, `iron_teams`, `iron_team_members`, `iron_projects`, `iron_project_revisions` (as quatro `iron_*` vazias);
  - funções `iron_can_access_team`, `iron_join_creator`, `iron_save_project`, `is_active`, `is_staff`, `profile_guard`, `rls_auto_enable`;
  - um único usuário, `owner`;
  - nenhuma Edge Function publicada.

**Interfaces:**
- Produces (schema `tests`, só em teste):
  - `tests.create_user(email text) returns uuid`: insere em `auth.users`;
  - `tests.as_user(uid uuid)`: `set local role authenticated` + `request.jwt.claims` com `sub`;
  - `tests.as_anon()`;
  - `tests.as_service()`: role `service_role`;
  - `tests.reset_role()`.
- Scripts npm: `db:start` = `supabase start`, `db:reset` = `supabase db reset`, `db:test` = `supabase test db`.

- [ ] **Step 1:** `npx supabase@2 init`. Em `config.toml`: `[auth] enable_signup = false`, `site_url = "http://localhost:5173"`, `additional_redirect_urls = ["http://localhost:5173"]`, `[db] major_version = 15`.
- [ ] **Step 2:** Mova `schema.sql` + `grants.sql` para a migração base; a migração existente `20261023_fix_profile_guard_auth_deletion.sql` fica depois dela. Rode `supabase db reset` e confira que termina sem erro.
- [ ] **Step 2b:** Compare o catálogo local com o de produção: a mesma consulta de tabelas, colunas e tipos (`information_schema.columns`) e de funções (`pg_proc` em `public`) rodada no local e na produção (via `POST https://api.supabase.com/v1/projects/{ref}/database/query` com `read_only: true`). As listas devem ser iguais.
- [ ] **Step 3:** Escreva `000_helpers.sql` (`create extension if not exists pgtap; create schema tests;` + funções acima) e `001_smoke.test.sql` com `select plan(1); select has_table('public','profiles'); select * from finish();`.
- [ ] **Step 4:** `npm run db:test` → `All tests successful`.
- [ ] **Step 5:** No CI, crie o job `database`: `supabase/setup-cli@v1` (version `2.x`), depois `supabase start -x studio,imgproxy,inbucket`, `supabase db reset`, `supabase test db`.
- [ ] **Step 6:** Commit `chore(db): ambiente Supabase local com pgTAP e CI`.

### Task 2: Papéis, equipes e fechamento das tabelas

**Files:**
- Create: `supabase/migrations/20261203000000_iron_teams_roles.sql`, `supabase/tests/010_roles.test.sql`

**Interfaces:**
- Produces:
  - tipos `public.iron_role ('admin_geral','tecnico','estudante')` (o tipo antigo é renomeado para `iron_role_legacy` e removido no fim) e `public.iron_team_status ('active','suspended')`;
  - tabela `public.iron_teams` (colunas da spec §7: `id, name, ftc_number unique, institution, city, seat_limit, status, approved_by, created_at`);
  - `profiles` com colunas novas `team_id uuid references iron_teams on delete restrict` e `protected boolean not null default false`;
  - `audit_logs` com a coluna nova `team_id uuid`.

- [ ] **Step 1: Testes que falham** (`010_roles.test.sql`). Os testes do pgTAP rodam depois de todas as migrações, então a conversão fica numa função pura, `public.iron_map_legacy_role(p_old text) returns table(role public.iron_role, active boolean, protected boolean)`, que a migração usa e o teste chama direto:
  - `legacy_owner_becomes_protected_admin`: `('owner')` → `('admin_geral', true, true)`;
  - `legacy_admin_becomes_admin_geral`: `('admin')` → `('admin_geral', true, false)`;
  - `legacy_member_inactive_without_team`: `member`, `mentor` e `viewer` → `('estudante', false, false)`;
  - `role_team_check`: inserir `tecnico` sem `team_id` → `throws_ok(..., '23514')`.
  - `one_active_tecnico_per_team`: segundo técnico ativo na mesma equipe → `'23505'`.
  - `tables_closed`: para cada tabela de `public`, `tests.as_user(x)` + `select` → `throws_ok(..., '42501')`; idem para `tests.as_anon()`.

  > Exceção ao check `role_team_check`: contas legadas com `role='estudante'` e `team_id is null` só podem existir com `active = false`. O check fica `(role='admin_geral' and team_id is null) or (role<>'admin_geral' and (team_id is not null or active = false))`.

- [ ] **Step 2:** `npm run db:test` → falham.
- [ ] **Step 3:** Escreva a migração, nesta ordem:
  0. remove os objetos da branch roadmap, vazios em produção e que o projeto 2 vai redesenhar:
     - tabelas `iron_project_revisions`, `iron_projects`, `iron_team_members`;
     - funções `iron_save_project`, `iron_can_access_team`, `iron_join_creator`, `is_active`.

     Antes de remover, a migração aborta se alguma dessas tabelas tiver linhas: `do $$ begin if exists(select 1 from public.iron_projects) then raise exception ...`;
  1. recria `iron_teams` com as colunas novas (a tabela antiga está vazia, então `drop table` + `create table`);
  2. adiciona as colunas;
  3. converte o enum (`alter column role type ... using case ...`);
  4. `drop trigger profile_guard` e `drop function public.profile_guard`, `public.is_staff`;
  5. drop das políticas `profile_select`, `profile_update`, `audit_select`;
  6. checks e índice único parcial `iron_one_tecnico_per_team on profiles(team_id) where role='tecnico' and active`;
  7. `revoke all on all tables in schema public from anon, authenticated`;
  8. `alter default privileges in schema public revoke all on tables from anon, authenticated`;
  9. RLS ligada em `iron_teams`.
- [ ] **Step 4:** `npm run db:test` → passam.
- [ ] **Step 5:** Commit `feat(db): papéis admin_geral/tecnico/estudante e tabelas fechadas`.

### Task 3: Núcleo de autorização, `iron_me`, termos e registro de acesso

**Files:**
- Create: `supabase/migrations/20261203000100_iron_core_terms.sql`, `supabase/tests/020_core.test.sql`

**Interfaces:**
- Produces:
  - `public.iron_terms_kind enum ('uso','privacidade','responsabilidade_tecnico')`;
  - tabelas `iron_terms_versions(id uuid pk, kind, version text, body_md text, sha256 text, published_at, active bool)` (índice único parcial: um `active` por `kind`), `iron_terms_acceptances(user_id, terms_version_id, accepted_at, pk(user_id, terms_version_id))` e `iron_access_log(id bigserial, user_id, ip inet, user_agent text, at timestamptz default now())`;
  - `public.iron_required_kinds(r iron_role) returns iron_terms_kind[]` (immutable);
  - `public.iron_pending_terms(uid uuid) returns setof iron_terms_versions`;
  - `public.iron_require(p_roles iron_role[] default null, p_allow_pending_terms bool default false) returns public.profiles`: lê o perfil de `auth.uid()` e exige `active`, equipe `active` (se houver equipe), papel em `p_roles` (se informado) e nenhum termo pendente (a menos que permitido); senão `42501`;
  - `public.iron_me() returns jsonb`: formato `{profile:{id,display_name,role,active,protected}, team:{id,name,ftc_number,status,seat_limit,seats_used}|null, pending_terms:[{id,kind,version,sha256}]}`. Grava `iron_access_log` com IP de `current_setting('request.headers', true)::json->>'x-forwarded-for'` (primeiro valor). Conta inativa ou equipe suspensa **não** lança erro: retorna os dados para o app mostrar a mensagem;
  - `public.iron_active_terms() returns setof jsonb` `{id,kind,version,sha256,body_md}`, para `anon` e `authenticated`;
  - `public.iron_accept_terms(p_ids uuid[]) returns void`: aceita só versões ativas que sejam exigidas pelo papel; ids estranhos → `P0001`.

- [ ] **Step 1: Testes que falham:**
  - `me_returns_team_and_seats`;
  - `me_logs_access` (uma linha nova em `iron_access_log`);
  - `pending_terms_for_new_tecnico` (3 kinds) e `pending_terms_for_estudante` (2);
  - `accept_terms_clears_pending`;
  - `accept_wrong_kind_rejected` (estudante aceitando `responsabilidade_tecnico` → `P0001`);
  - `pending_terms_block_rpcs`: estudante com termo pendente chama `public.iron_require()` → `42501`;
  - `suspended_team_blocks_require`;
  - `active_terms_visible_to_anon`.
- [ ] **Step 2:** Rode e veja falhar.
- [ ] **Step 3:** Implemente a migração. `grant execute` conforme as Global Constraints. Revogue `iron_require`, `iron_pending_terms` e `iron_required_kinds` de `public` (são internas).
- [ ] **Step 4:** Rode e veja passar.
- [ ] **Step 5:** Commit `feat(db): iron_me, termos versionados e registro de acesso`.

### Task 4: Pedido de adesão público

**Files:**
- Create:
  - `supabase/migrations/20261203000200_iron_team_requests.sql`;
  - `supabase/tests/030_requests.test.sql`;
  - `supabase/functions/_shared/http.ts`;
  - `supabase/functions/_shared/teamRequest.ts`;
  - `supabase/functions/_shared/teamRequest.test.ts` (Vitest);
  - `supabase/functions/submit-team-request/index.ts`.
- Modify: `vite.config.ts` (`test.include` passa a cobrir `supabase/functions/_shared/**/*.test.ts`).

**Interfaces:**
- Produces:
  - `iron_request_status enum ('pending','approved','rejected')`;
  - tabela `iron_team_requests` (spec §7 + §9.1, mais os campos de `docs/termos/formulario-de-adesao.md`): `student_age_bands text[]`, `institution_authorized text check in ('sim','nao','nao_se_aplica')`, `hardware text[]`, `hardware_other text`, `terms_versions uuid[]` (no lugar de `terms_version_id`), `declarations jsonb`, `ip_hash text`;
  - `public.iron_svc_submit_team_request(p jsonb, p_ip_hash text) returns void` (service role): revalida; **silenciosamente** não insere se o e-mail já tem conta, já existe pedido `pending` com o mesmo e-mail ou FTC, `ip_hash` tem ≥ 3 pedidos na última hora ou o e-mail tem ≥ 3 nas últimas 24 h;
  - `_shared/teamRequest.ts`:
    - `export type TeamRequestInput` (campos camelCase do formulário);
    - `export const REQUIRED_DECLARATIONS: readonly string[]` (os 7 textos do formulário, copiados verbatim de `docs/termos/formulario-de-adesao.md`, Etapa 4, sem a caixa do captcha);
    - `export function validateTeamRequest(input: unknown): { ok: true; value: TeamRequestInput } | { ok: false; errors: Record<string, string> }`;
    - `export function toDbPayload(v: TeamRequestInput): Record<string, unknown>`.
    - Não importa nada de Deno.
  - `_shared/http.ts`: `cors`, `json(body, status)`, `getCaller(req): Promise<{ id: string } | Response>`, `serviceClient()`.
  - Edge `submit-team-request`: `POST {request: TeamRequestInput, captchaToken: string}` → sempre `200 {ok:true}`, exceto `400 {errors}` em validação e `403` se o captcha falhar. Verifica o Turnstile em `https://challenges.cloudflare.com/turnstile/v0/siteverify` com o segredo `TURNSTILE_SECRET`. Calcula `ip_hash = sha256(ip + IP_HASH_SALT)`.

- [ ] **Step 1: Testes Vitest que falham:**
  - `validateTeamRequest` aceita o exemplo completo;
  - recusa `ftcNumber` não inteiro, `intendedUse` com 19 caracteres, e-mail inválido e `expectedStudents` 201;
  - recusa quando falta qualquer item de `REQUIRED_DECLARATIONS` (mensagem `"Marque todas as declarações obrigatórias."`).
- [ ] **Step 2: Testes pgTAP que falham:**
  - `submit_inserts_pending`;
  - `submit_duplicate_email_is_silent` (2ª chamada não insere e não lança);
  - `submit_existing_account_is_silent`;
  - `submit_throttle_ip` (4ª chamada na hora não insere);
  - `svc_not_callable_by_authenticated` (`42501`).
- [ ] **Step 3:** Implemente a migração, o módulo compartilhado e a Edge Function.
- [ ] **Step 4:** `npm test` e `npm run db:test` passam. Faça a verificação manual com `supabase functions serve` + `curl` com o token de teste do Turnstile `1x0000000000000000000000000000000AA` → `200`.
- [ ] **Step 5:** Commit `feat: pedido de adesão público com captcha e limite de envios`.

### Task 5: RPCs da Administração geral

**Files:**
- Create: `supabase/migrations/20261203000300_iron_admin.sql`, `supabase/tests/040_admin.test.sql`

**Interfaces:**
- Produces (todas chamam `iron_require(array['admin_geral'])` e auditam):
  - `iron_admin_list_requests(p_status iron_request_status default 'pending') returns setof jsonb`: pedidos de equipe e `iron_seat_requests` com campo `kind: 'team' | 'seats'`;
  - `iron_admin_reject_request(p_id uuid, p_note text) returns void`;
  - `iron_admin_list_teams() returns setof jsonb` `{id,name,ftc_number,city,status,seat_limit,seats_used,tecnico:{id,display_name}|null}`;
  - `iron_admin_team_detail(p_team uuid) returns jsonb` `{team, members:[{id,display_name,email,role,active}], audit:[últimos 100]}`;
  - `iron_admin_set_seat_limit(p_team uuid, p_limit int) returns void`: `P0001 'O limite não pode ficar abaixo das vagas ocupadas (N).'`;
  - `iron_admin_resolve_seat_request(p_id uuid, p_approve bool, p_new_limit int default null) returns void`;
  - `iron_admin_set_team_status(p_team uuid, p_status iron_team_status) returns void`;
  - `iron_admin_transfer_member(p_user uuid, p_team uuid, p_role iron_role) returns void`: respeita o índice de um técnico ativo e as vagas, e ativa a conta;
  - `iron_admin_set_profile_active(p_user uuid, p_active bool) returns void`: `protected` → `42501`; o próprio → `P0001`;
  - `iron_admin_publish_terms(p_kind iron_terms_kind, p_version text, p_body text) returns uuid`: calcula `sha256` com `encode(digest(p_body,'sha256'),'hex')` (`pgcrypto`) e desativa a anterior;
  - `iron_admin_list_audit(p_limit int default 200, p_team uuid default null) returns setof jsonb`;
  - `iron_svc_approve_team_request(p_actor uuid, p_request uuid, p_seat_limit int, p_tecnico uuid) returns uuid` (service role): confere que `p_actor` é `admin_geral` ativo, cria a equipe, cria o perfil `tecnico` de `p_tecnico` (usuário já convidado pela Edge), marca o pedido como `approved` e audita `team.approve`. Devolve `team_id`;
  - tabela `iron_seat_requests` (spec §7).

- [ ] **Step 1: Testes que falham:**
  - `non_admin_gets_42501` para cada RPC `iron_admin_*` (loop com `throws_ok`);
  - `approve_creates_team_and_tecnico`;
  - `reject_sets_note`;
  - `seat_limit_below_used_rejected`;
  - `suspend_team_blocks_members` (`iron_require` de um estudante → `42501`);
  - `transfer_moves_member_and_audits`;
  - `cannot_deactivate_protected`;
  - `publish_terms_makes_new_version_pending`.
- [ ] **Step 2:** Rode e veja falhar.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** Rode e veja passar.
- [ ] **Step 5:** Commit `feat(db): painel da Administração geral (pedidos, equipes, vagas, auditoria, termos)`.

### Task 6: RPCs da equipe e reserva de vagas

**Files:**
- Create:
  - `supabase/migrations/20261203000400_iron_team_members.sql`;
  - `supabase/tests/050_team.test.sql`;
  - `tests/integration/race-seats.test.ts`.
- Modify:
  - `package.json`: devDependency `pg@8.13.1`, `@types/pg@8.11.10`; script `test:integration` = `vitest run tests/integration`;
  - `vite.config.ts`: exclui `tests/integration` do `npm test` padrão.

**Interfaces:**
- Produces:
  - `iron_team_members() returns setof jsonb` `{id,display_name,role,active,email?}`: `email` só quando quem chama é `tecnico`;
  - `iron_set_student_active(p_user uuid, p_active bool) returns void` (técnico, só estudantes da própria equipe);
  - `iron_request_more_seats(p_seats int, p_note text) returns uuid` (técnico; um pedido `pending` por vez);
  - `iron_svc_add_member(p_actor uuid, p_user uuid, p_display_name text, p_role iron_role, p_team uuid default null) returns uuid`:
    - se o ator é `tecnico`: `p_role` precisa ser `estudante`, e `p_team` é **ignorado** e substituído pela equipe do ator;
    - se é `admin_geral`: `p_team` é obrigatório, e `p_role` é `tecnico` ou `estudante`;
    - para `estudante`: `select ... from iron_teams where id = team for update`, conta os estudantes da equipe e lança `P0001 'Sua equipe não tem vagas livres.'` se `count >= seat_limit`;
    - insere o perfil `active = true`, audita e retorna o `team_id` usado;
  - `iron_svc_check_delete(p_actor uuid, p_target uuid) returns void`: técnico → só estudantes da própria equipe; admin_geral → qualquer conta não `protected`, exceto a própria; senão `42501`.

- [ ] **Step 1: Testes pgTAP que falham:**
  - `estudante_sees_names_not_emails`;
  - `tecnico_sees_emails`;
  - `tecnico_cannot_touch_other_team`;
  - `svc_add_member_ignores_foreign_team`;
  - `svc_add_member_full_team_rejected`;
  - `deleting_student_frees_seat`;
  - `check_delete_rules` (4 casos).
- [ ] **Step 2: Teste de integração que falha** (`race-seats.test.ts`):
  - conecta em `postgresql://postgres:postgres@127.0.0.1:54322/postgres` como `service_role` (`set role service_role`);
  - cria uma equipe com `seat_limit = 1`;
  - roda `Promise.all` com 5 chamadas de `iron_svc_add_member` em **5 conexões distintas**;
  - espera `1` fulfilled e `4` rejeitadas com `/vagas livres/`.
- [ ] **Step 3:** Implemente.
- [ ] **Step 4:** `npm run db:test` e `npm run test:integration` passam. Inclua `npm run test:integration` no job `database` do CI.
- [ ] **Step 5:** Commit `feat(db): membros da equipe e reserva atômica de vagas`.

### Task 7: Edge Functions de aprovação, convite e exclusão

**Files:**
- Create: `supabase/functions/approve-team-request/index.ts`
- Modify: `supabase/functions/invite-member/index.ts`, `supabase/functions/delete-member/index.ts` (usar `_shared/http.ts`)

**Interfaces:**
- Consumes: `iron_svc_approve_team_request`, `iron_svc_add_member`, `iron_svc_check_delete` (Tasks 5 e 6).
- Produces (todas exigem JWT; `redirect_to` com a mesma regra atual de origem):
  - `approve-team-request`: `POST {request_id, seat_limit, redirect_to?}`. Fluxo:
    1. `getCaller`;
    2. lê o pedido `pending` com o service client;
    3. `inviteUserByEmail(contact_email, {data:{display_name: contact_name}})`;
    4. `rpc('iron_svc_approve_team_request', {p_actor, p_request, p_seat_limit, p_tecnico: created.id})`.

    Se o passo 4 falhar, `auth.admin.deleteUser(created.id)` e repassa o erro.
  - `invite-member`: `POST {email, display_name, role?, team_id?, redirect_to?}`: convida e chama `iron_svc_add_member`. Se o RPC falhar, apaga o usuário criado e responde `409` com a mensagem do RPC.
  - `delete-member`: `POST {user_id}`: chama `iron_svc_check_delete`; se passar, `auth.admin.deleteUser` (o perfil sai por CASCADE e a vaga é liberada).
  - Mapeamento de erros do Postgres: `42501` → `403`, `P0001` → `409`, demais → `500` com mensagem genérica (sem detalhes internos).

- [ ] **Step 1:** Escreva o roteiro de verificação manual em `supabase/functions/README.md` com `curl` contra `supabase functions serve` cobrindo:
  - aprovar;
  - convidar estudante até lotar → `409`;
  - técnico excluir estudante de outra equipe → `403`.
- [ ] **Step 2:** Implemente as três funções.
- [ ] **Step 3:** Execute o roteiro e anote no PR os códigos HTTP obtidos, que devem ser `200`, `200…409` e `403`.
- [ ] **Step 4:** Commit `feat(functions): aprovação de equipes e convites com vagas`.

### Task 8: Retenção automática

**Files:**
- Create: `supabase/migrations/20261203000500_iron_retention.sql`, `supabase/tests/060_retention.test.sql`
- Modify: `supabase/config.toml` (habilitar `pg_cron`, se necessário)

**Interfaces:**
- Produces:
  - `public.iron_purge_expired() returns jsonb` `{access_log:n, rejected_requests:n}`: apaga `iron_access_log` com `at < now() - interval '6 months'` e `iron_team_requests` com `status='rejected' and reviewed_at < now() - interval '12 months'`. Só `service_role` e `postgres`;
  - agendamento `cron.schedule('iron-purge', '17 3 * * *', 'select public.iron_purge_expired()')`.

- [ ] **Step 1: Teste que falha:** `purge_removes_only_expired`, com linhas de 7 meses e de 5 meses; só a de 7 sai. O mesmo vale para pedidos recusados de 13 e 11 meses.
- [ ] **Step 2:** Implemente.
- [ ] **Step 3:** Rode e veja passar.
- [ ] **Step 4:** Commit `feat(db): retenção de registros de acesso e pedidos recusados`.

### Task 9: Termos v1 carregados no banco a partir de `docs/termos/`

**Files:**
- Create: `scripts/build-terms-migration.mjs`, `scripts/build-terms-migration.test.ts`, `supabase/migrations/20261203000600_iron_terms_v1.sql` (gerado e versionado)
- Modify: `package.json` (script `terms:build`)

**Interfaces:**
- Produces:
  - `buildTermsMigration(files: {kind, version, path}[]): string`: SQL que insere em `iron_terms_versions` com `active = true`, corpo entre `$iron_terms$...$iron_terms$` e `sha256` calculado em Node (`crypto.createHash('sha256')`) sobre o texto UTF-8 exato;
  - mapeamento:
    - `uso` → `docs/termos/termos-de-uso.md`;
    - `privacidade` → `docs/termos/politica-de-privacidade.md`;
    - `responsabilidade_tecnico` → `docs/termos/termo-de-responsabilidade-do-tecnico.md`;
    - versão `1.0` para os três.

- [ ] **Step 1: Testes Vitest que falham:**
  - o SQL contém três `insert` e o hash de um texto fixo `"abc"` (`ba7816bf…15ad`);
  - recusa um corpo que contenha o delimitador `$iron_terms$`.
- [ ] **Step 2:** Implemente o script e gere a migração.
- [ ] **Step 3:** Teste pgTAP `terms_v1_hash_matches`: `encode(digest(body_md,'sha256'),'hex') = sha256` para as três versões.
- [ ] **Step 4:** Commit `feat(db): termos v1.0 publicados a partir de docs/termos`.

### Task 10: Camada de API do app

**Files:**
- Modify: `src/auth/authApi.ts`
- Create: `src/auth/teamApi.ts`, `src/auth/adminApi.ts`, `src/auth/authApi.test.ts`

**Interfaces:**
- Produces, em `authApi.ts`:
  - `export type Role = 'admin_geral' | 'tecnico' | 'estudante'`;
  - `export type Team = { id: string; name: string; ftc_number: number; status: 'active' | 'suspended'; seat_limit: number; seats_used: number }`;
  - `export type Profile = { id: string; display_name: string; role: Role; active: boolean; protected: boolean }`;
  - `export type TermsRef = { id: string; kind: 'uso' | 'privacidade' | 'responsabilidade_tecnico'; version: string; sha256: string }`;
  - `export type Me = { profile: Profile; team: Team | null; pending_terms: TermsRef[] }`;
  - `export async function rpc<T>(fn: string, token: string | null, args?: Record<string, unknown>): Promise<T>`: `POST /rest/v1/rpc/{fn}`; erro com `code '42501'` vira `AuthError(msg, 403)`;
  - `fetchMe(token): Promise<Me>`;
  - `fetchActiveTerms(): Promise<(TermsRef & { body_md: string })[]>` (sem token, usa a chave pública);
  - `acceptTerms(token, ids: string[]): Promise<void>`;
  - `submitTeamRequest(input: TeamRequestInput, captchaToken: string): Promise<void>`: `400` lança `ValidationError` com `errors`;
  - removidos: `fetchProfile`, `listProfiles`, `updateProfile`;
  - `ROLE_LABELS`: `{admin_geral:'Administração geral', tecnico:'Técnico', estudante:'Estudante'}`.
- Em `teamApi.ts`: `listTeamMembers`, `setStudentActive`, `requestMoreSeats`, `inviteStudent(token, {email, display_name})`, `deleteMember`.
- Em `adminApi.ts`: um wrapper por RPC da Task 5, mais `approveTeamRequest(token, id, seatLimit)`, `inviteTecnico(token, {email, display_name, team_id})`, `listAudit`.

- [ ] **Step 1: Testes Vitest que falham** (com `vi.stubGlobal('fetch', ...)`):
  - `rpc` monta `POST /rest/v1/rpc/iron_me` com `Authorization: Bearer t`;
  - `42501` vira `AuthError` status `403`;
  - `submitTeamRequest` com `400 {errors:{ftcNumber:'…'}}` lança `ValidationError` com `errors.ftcNumber`.
- [ ] **Step 2:** Implemente.
- [ ] **Step 3:** `npm test` e `npm run typecheck`. O typecheck vai apontar os usos antigos (`isStaff`, `MembersDialog`); deixe-os para as Tasks 11 e 13, mas o `npm test` deve passar.
- [ ] **Step 4:** Commit `feat(app): cliente RPC para equipes, administração e termos`.

### Task 11: Portão de autenticação com equipe e termos

**Files:**
- Modify: `src/auth/AuthGate.tsx`, `src/auth/AuthContext.ts`, `src/auth/session.ts`, `src/auth/session.test.ts`, `src/components/shell/TopBar.tsx:249`, `src/App.tsx:533`, `package.json`
- Create: `src/auth/TermsScreen.tsx`, `src/auth/TermsMarkdown.tsx`

**Interfaces:**
- Consumes: `fetchMe`, `fetchActiveTerms`, `acceptTerms` (Task 10).
- Produces:
  - `CachedProfile = { userId; me: Me; validatedAt }`;
  - `offlineProfileFor(session, now)` devolve `null` também quando `me.team?.status === 'suspended'` ou `me.pending_terms.length > 0`;
  - `AuthContextValue` troca `isStaff` por `isAdminGeral: boolean` e `isTecnico: boolean`, e ganha `team: Team | null`, `openTeam()` e `openAdmin()`, no lugar de `openMembers`;
  - nova `Phase` `{ name: 'terms'; session; me }`;
  - mensagens de `validateSession`:
    - inativo → `'Seu acesso está suspenso. Fale com o técnico da sua equipe.'`;
    - equipe suspensa → `'O acesso da sua equipe está suspenso. O técnico foi informado pela Administração do IRONLab.'`;
  - `TermsMarkdown({ markdown }: { markdown: string })`: `react-markdown` + `remark-gfm`, sem HTML bruto;
  - `TermsScreen({ me, token, onAccepted })`:
    - lista cada termo pendente com o texto em uma área rolável;
    - mostra uma caixa "Li e aceito {título} (v{version})" por termo;
    - o botão "Continuar" só habilita com todas marcadas e chama `acceptTerms`.

- [ ] **Step 1: Testes que falham** (`session.test.ts`):
  - `offline_denied_when_team_suspended`;
  - `offline_denied_with_pending_terms`;
  - `offline_allowed_within_grace`.
- [ ] **Step 2:** `npm i react-markdown@10.1.0 remark-gfm@4.0.1`. Implemente `session.ts` e veja os testes passarem.
- [ ] **Step 3:** Implemente `AuthGate`, `TermsScreen`, `TermsMarkdown` e os novos itens de menu:
  - TopBar: "Minha equipe" para técnico e estudante, "Administração" para admin_geral;
  - App: comando equivalente na paleta.
- [ ] **Step 4:** Verificação manual com o Supabase local:
  - técnico recém-convidado vê 3 termos;
  - estudante vê 2;
  - depois de aceitar, entra;
  - desligar a rede mantém o acesso offline.

  `npm run typecheck && npm run lint && npm test` passam.
- [ ] **Step 5:** Commit `feat(app): aceite de termos e contexto de equipe no login`.

### Task 12: Tela "Solicitar acesso para minha equipe"

**Files:**
- Create:
  - `src/auth/request/RequestAccessForm.tsx`;
  - `src/auth/request/requestDraft.ts`;
  - `src/auth/request/requestDraft.test.ts`;
  - `src/auth/request/Turnstile.tsx`.
- Modify: `src/auth/AuthScreens.tsx` (link na `LoginForm`), `src/auth/AuthGate.tsx` (fase `request-access`), `src/env.d.ts` (`VITE_TURNSTILE_SITE_KEY`), `.env.example`, `src/styles/auth.css`

**Interfaces:**
- Consumes: `validateTeamRequest`, `REQUIRED_DECLARATIONS` de `supabase/functions/_shared/teamRequest.ts` (import relativo), `submitTeamRequest`, `fetchActiveTerms`.
- Produces:
  - `loadDraft(): Partial<TeamRequestInput>`, `saveDraft(d)`, `clearDraft()`: chave `ironlab.teamRequest.draft.v1`, com try/catch como em `src/lib/storage.ts`;
  - `RequestAccessForm({ onBack })`: etapas Equipe → Responsável → Uso → Termos → Revisão, com os campos e as opções de `docs/termos/formulario-de-adesao.md`. Cada termo abre em `TermsMarkdown` antes de a caixa ser liberada;
  - mensagem final verbatim do formulário, com o prazo vindo de `VITE_REQUEST_REVIEW_DAYS` (padrão `5`);
  - `Turnstile({ siteKey, onToken })`: carrega `https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit` uma vez.

- [ ] **Step 1: Testes que falham:**
  - `draft_roundtrip`;
  - `draft_survives_corrupt_storage` (JSON inválido → `{}`).
- [ ] **Step 2:** Implemente o rascunho e veja os testes passarem.
- [ ] **Step 3:** Implemente o formulário. A validação de cada etapa usa `validateTeamRequest`, filtrando os erros dos campos da etapa.
- [ ] **Step 4:** Verificação manual com o Supabase local e a chave de teste do Turnstile `1x00000000000000000000AA`:
  - enviar → linha `pending` no banco;
  - recarregar no meio → rascunho restaurado.
- [ ] **Step 5:** Commit `feat(app): formulário público de adesão de equipe`.

### Task 13: "Minha equipe" para técnico e estudante

**Files:**
- Create: `src/auth/TeamDialog.tsx`
- Delete: `src/auth/MembersDialog.tsx`
- Modify: `src/auth/AuthGate.tsx`, `src/styles/components.css`

**Interfaces:**
- Consumes: `teamApi` (Task 10), `useAuth().team`.
- Produces: `TeamDialog({ token, me, team, onClose })`:
  - cabeçalho "{team.name} · FTC {ftc_number}" e o contador `"{seats_used} de {seat_limit} vagas"`;
  - **técnico:**
    - botão "Convidar estudante" (desabilitado quando lotado, com a dica "Peça mais vagas à Administração");
    - suspender ou reativar;
    - excluir com confirmação digitando o nome (reaproveitar o padrão do `MembersDialog`);
    - "Pedir mais vagas", com quantidade e observação;
  - **estudante:** só leitura (nomes e papéis);
  - offline: o mesmo toast atual de indisponibilidade.

- [ ] **Step 1:** Implemente.
- [ ] **Step 2:** Verificação manual:
  - técnico convida até lotar e o botão desabilita;
  - excluir libera a vaga;
  - o estudante não vê e-mails.

  `npm run typecheck && npm run lint && npm test` passam.
- [ ] **Step 3:** Commit `feat(app): gestão da equipe pelo técnico`.

### Task 14: Painel da Administração geral

**Files:**
- Create: `src/admin/AdminPanel.tsx`, `src/admin/RequestsTab.tsx`, `src/admin/TeamsTab.tsx`, `src/admin/AuditTab.tsx`, `src/styles/admin.css`
- Modify: `src/auth/AuthGate.tsx`, `src/components/shell/TopBar.tsx` (contador de pedidos pendentes no item "Administração")

**Interfaces:**
- Consumes: `adminApi` (Task 10).
- Produces: `AdminPanel({ token, onClose })`, em um `Dialog` largo com três abas:
  - **Pedidos:**
    - lista de pedidos de equipe e de vagas;
    - o detalhe mostra todos os campos, as declarações e as versões aceitas;
    - "Aprovar" pede o número de vagas (sugestão = `expected_students`);
    - "Recusar" exige motivo;
    - a lista mostra o checklist interno do formulário;
  - **Equipes:**
    - tabela com nome, FTC, cidade, técnico, vagas e status;
    - o detalhe permite alterar vagas, suspender ou reativar, trocar o técnico (`inviteTecnico` ou `transfer`), transferir membro e ver a auditoria da equipe;
    - a seção "Contas sem equipe" lista as contas legadas inativas, para atribuir equipe e papel;
  - **Auditoria:** últimos 200 eventos com filtro por equipe;
  - **Termos** (subseção da aba Auditoria):
    - versão ativa de cada termo;
    - "Publicar nova versão" com campo de versão e texto e o aviso "Todos precisarão aceitar novamente".

- [ ] **Step 1:** Implemente.
- [ ] **Step 2:** Verificação manual ponta a ponta no Supabase local:
  1. pedido enviado pela Task 12;
  2. aprovar com 3 vagas → e-mail de convite no Inbucket (`http://127.0.0.1:54324`);
  3. o técnico define a senha, aceita os termos, convida 3 estudantes e o 4º é bloqueado;
  4. suspender a equipe → o estudante é desconectado na revalidação seguinte.
- [ ] **Step 3:** `npm run typecheck && npm run lint && npm test`.
- [ ] **Step 4:** Commit `feat(app): painel da Administração geral`.

### Task 15: Biblioteca local separada por conta

**Files:**
- Modify: `src/utils/projectStorage.ts`, `src/utils/projectStorage.test.ts`, `src/app/useProject.ts`, `src/lib/idb.ts` (sessões), `src/utils/testSessions.ts`

**Interfaces:**
- Produces:
  - `storageScope(userId: string): { libraryKey: string; projectKey: string; sessionsDb: string }`: `ironlab-project-library-v1:{userId}` etc.;
  - `migrateLegacyStorage(userId: string): boolean`: move as chaves antigas sem sufixo para o escopo do usuário, **uma única vez por dispositivo**, marcando `ironlab.legacyMigratedTo = userId`. Retorna `true` se moveu;
  - `useProject` recebe `userId` de `useAuth().profile.id`.

- [ ] **Step 1: Testes que falham:**
  - `scope_isolates_users`: o projeto salvo por A não aparece para B;
  - `legacy_migrates_once`: a 1ª conta recebe os dados e a 2ª não.
- [ ] **Step 2:** Implemente.
- [ ] **Step 3:** Rode e veja passar.
- [ ] **Step 4:** Commit `fix(storage): biblioteca local separada por conta`.

### Task 16: Documentação e versão

**Files:**
- Create: `docs/equipes/como-solicitar-acesso.md`, `docs/equipes/guia-administracao.md`
- Modify: `docs/user-management.md`, `docs/autenticacao.md`, `README.md`, `CHANGELOG.md`, `package.json` (`0.32.0`), `src-tauri/tauri.conf.json`, `src-tauri/Cargo.toml`, `.env.example`

**Conteúdo pinado:**
- `como-solicitar-acesso.md`:
  - público;
  - quem pode pedir;
  - o passo a passo do formulário, com um link para `docs/termos/formulario-de-adesao.md`;
  - prazo de análise;
  - papéis;
  - vagas;
  - autorização dos pais coletada pela escola, que precisa cobrir ferramentas digitais (ver `docs/termos/README.md`).
- `guia-administracao.md`:
  - checklist de análise (do formulário);
  - aprovar, recusar, vagas, suspender, transferir e trocar técnico;
  - auditoria e publicação de termos;
  - seção **Implantação**, em ordem:
    1. `supabase link`;
    2. `supabase db push`;
    3. publicar as Edge Functions `submit-team-request` (sem verificação de JWT) e `approve-team-request`, `invite-member`, `delete-member` (com JWT);
    4. segredos `TURNSTILE_SECRET` e `IP_HASH_SALT`;
    5. Auth: desligar "Allow new users to sign up" e configurar a URL do site e os redirects;
    6. habilitar `pg_cron`;
    7. `VITE_TURNSTILE_SITE_KEY` no build;
    8. testar primeiro no projeto de homologação.
- `user-management.md` e `autenticacao.md`: reescritos para os papéis novos, com remoção de `owner/admin/mentor/member/viewer`.
- CHANGELOG `0.32.0`: equipes, papéis, adesão, termos, tabelas fechadas e retenção.

- [ ] **Step 1:** Escreva os documentos e altere as versões.
- [ ] **Step 2:** Verifique: `grep -rn "owner\|mentor\|viewer" src docs/user-management.md docs/autenticacao.md` não retorna papéis antigos, exceto o texto da migração; `npm run build` passa.
- [ ] **Step 3:** Commit `docs: guias de adesão e administração; versão 0.32.0`.
