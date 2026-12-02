# Equipes e permissões no Supabase — design

**Data:** 2026-12-02 · **Projeto 1 de 3** da reestruturação de dados do IRONLab
(2: edição em tempo real sem conflitos · 3: proteção do app desktop)

## 1. Intenção

Hoje o IRONLab tem uma única lista global de pessoas (`profiles` com
`owner/admin/mentor/member/viewer`) e os robôs ficam só no dispositivo. Não
existe o conceito de equipe. O objetivo é transformar o IRONLab em uma
plataforma para várias equipes FTC, em que:

- a **Administração geral** (os mantenedores do IRONLab) recebe pedidos de
  equipes, aprova, define limites e enxerga todas as equipes;
- cada **equipe** tem **1 técnico** (administrador local) e **até X
  estudantes**, com X definido individualmente para cada equipe;
- ninguém vê ou altera dados de outra equipe, **mesmo com o app modificado**
  (engenharia reversa). A segurança mora no servidor, não no app.

Este projeto é a base dos projetos 2 e 3: o tempo real precisa saber quem
pertence a qual equipe, e a proteção do app depende de o servidor ser a única
autoridade.

## 2. Objetivos

1. Papéis novos: `admin_geral`, `tecnico`, `estudante`.
2. Cada técnico e cada estudante pertence a **exatamente uma** equipe.
3. Fluxo de entrada de equipe: **pedido público → análise → aprovação →
   convite do técnico**.
4. Limite de vagas de estudantes **por equipe**, definido na aprovação e
   alterável depois pela Administração geral. O limite é aplicado no banco.
5. Contas **individuais com e-mail próprio** para todos (estudante incluído).
6. **Tabelas fechadas**: o app não tem permissão direta em nenhuma tabela. Toda
   leitura e escrita passa por funções no servidor (RPCs `security definer` ou
   Edge Functions), que conferem papel, equipe, estado e vagas.
7. Auditoria de toda ação administrativa.
8. **Pedido de adesão** preenchido pela equipe, com aceite dos **termos**
   versionados; cada pessoa aceita os termos que lhe cabem no primeiro acesso
   e de novo quando uma versão nova é publicada.
9. Documentação: termos, guia público "Como solicitar acesso" e guia interno da
   Administração geral.

## 3. Fora do escopo (não-objetivos)

- Guardar robôs, mapas, manutenção e sessões no servidor e sincronizar entre
  pessoas → **projeto 2**. Neste projeto os robôs continuam locais, mas
  separados por conta no dispositivo.
- Endurecimento do app desktop / Tauri → **projeto 3**.
- Pessoa em mais de uma equipe, ou troca de equipe pelo próprio usuário.
- Cobrança, planos ou pagamentos.
- Login sem e-mail (usuário gerado pelo técnico). Foi considerado e descartado.

## 4. Anti-objetivos (falhas mesmo se "funcionar")

- Qualquer `GRANT` de `select/insert/update/delete` em tabela para `anon` ou
  `authenticated`.
- A service role, ou qualquer segredo, dentro do app (`VITE_*`, Tauri, bundle).
- Um estudante conseguir ver nomes, e-mails ou dados de outra equipe, ou
  ultrapassar o limite de vagas por chamadas simultâneas.
- A interface ser a única barreira de uma regra. Toda regra vale no servidor;
  a interface só evita cliques inválidos.
- Formulário público que permita enumerar e-mails ou inundar a fila de pedidos.

## 5. Decisões tomadas com o usuário

| Tema | Decisão |
|---|---|
| Arquitetura | **Caminho B**: Supabase com tabelas fechadas; app só chama funções do servidor. Descartados: A (tabelas expostas com RLS — cada regra esquecida vira vazamento) e C (API própria — infraestrutura extra sem ganho de segurança sobre B hoje). |
| Equipes por pessoa | Uma só. Técnico e estudantes são destinados à própria equipe. |
| Entrada de equipe | A Administração geral recebe a solicitação, aprova e distribui as credenciais. Precisa de documentação sobre o processo. |
| Credenciais | Por equipe: **1 credencial de técnico** + **X credenciais de estudante**. |
| Valor de X | Definido **individualmente para cada equipe** que se cadastrar. |
| Tipo de conta | **Individual, com e-mail próprio**, inclusive estudantes. |
| Contas existentes | `owner`/`admin` viram `admin_geral`; as demais ficam **bloqueadas** até a Administração geral atribuir equipe e papel pelo painel (seção 7). |
| Documentação de adesão | A equipe **preenche um pedido de adesão** completo e **aceita os termos** elaborados pelo IRONLab (termos de uso, privacidade, responsabilidade do técnico). Sem anexo de comprovantes. |

## 6. Decisões do designer (podem ser revistas)

- **Administração geral pode ter mais de uma pessoa.** A conta `owner` atual
  vira `admin_geral` protegida: não pode ser rebaixada nem excluída por outro
  admin geral.
- **A Administração geral vê** os dados de qualquer equipe para dar suporte. Se
  editar algo, fica auditado com o nome dela.
- **Transferência de técnico ou estudante entre equipes:** só a Administração
  geral faz. A pessoa perde o acesso à equipe antiga; o que registrou continua
  no histórico com seu nome.
- **Troca de técnico:** só a Administração geral nomeia ou substitui o técnico
  de uma equipe. Há no máximo um técnico ativo por equipe.
- **Convite pendente ocupa vaga.** Se expirar ou for cancelado, ou se o
  estudante for removido, a vaga é liberada.
- **Suspender uma equipe** bloqueia o acesso de todos os seus membros sem
  apagar nada. Reativar devolve o acesso.
- **Estudante:** usa o app normalmente (mapa, manutenção, sessões). Não exclui
  robô, não gerencia pessoas. **Técnico:** tudo da equipe, mais gerenciar
  estudantes. No projeto 2 essas permissões passam a valer também para os
  dados na nuvem.
- **Aumento de vagas:** o técnico pede pelo app (um campo de texto curto); a
  Administração geral aprova ajustando o limite. Sem fluxo automático.
- **Equipe recusada** pode enviar um novo pedido; o histórico de pedidos é
  mantido.
- **Notificação de novo pedido:** fila dentro do app com contador. E-mail para
  a Administração geral fica como melhoria futura.

## 7. Modelo de dados

Nova migração `supabase/migrations/2026120X_iron_teams_roles.sql`. Nomes com
prefixo `iron_` como na branch `roadmap-foundations`, de onde se reaproveita a
ideia de `iron_teams`, mas **não** `iron_team_members`: como cada pessoa tem uma
equipe só, a equipe fica no perfil.

```
iron_role            enum: admin_geral | tecnico | estudante
iron_team_status     enum: active | suspended
iron_request_status  enum: pending | approved | rejected

iron_teams
  id uuid pk
  name text (2..120)
  ftc_number int unique         -- número oficial da equipe FTC
  institution text, city text
  seat_limit int  check (seat_limit between 0 and 200)
  status iron_team_status default 'active'
  approved_by uuid → auth.users, created_at

profiles  (tabela existente, alterada)
  id uuid pk → auth.users on delete cascade
  display_name text
  role iron_role
  team_id uuid → iron_teams null
  active bool
  -- check: role = 'admin_geral' ⇔ team_id is null
  -- índice único parcial: um técnico ativo por equipe
      unique (team_id) where role = 'tecnico' and active

iron_team_requests
  id uuid pk, created_at
  team_name, ftc_number, institution, city
  contact_name, contact_email           -- será o técnico
  expected_students int (1..200)
  -- pedido de adesão (seção 9.1)
  contact_phone text, contact_relation text   -- vínculo: professor, mentor, pai/mãe…
  institution_type text                       -- escola pública, privada, ONG, independente
  season text, team_since int
  intended_use text (≤ 1000)                  -- para que a equipe usará o IRONLab
  hardware text (≤ 500)                       -- Control Hub, Expansion Hubs, etc.
  how_found text (≤ 200)
  message text (≤ 1000)
  terms_version_id → iron_terms_versions      -- versões aceitas no envio
  declarations jsonb                          -- caixas marcadas (seção 9.1), com texto e versão
  accepted_at timestamptz
  status iron_request_status default 'pending'
  reviewed_by, reviewed_at, review_note
  approved_team_id → iron_teams null

iron_seat_requests                       -- pedido de mais vagas
  id, team_id, requested_by, requested_seats, note, status, reviewed_by, reviewed_at

iron_terms_versions                    -- termos publicados, imutáveis
  id, kind ('uso' | 'privacidade' | 'responsabilidade_tecnico'),
  version text, body_md text, sha256 text, published_at, active bool

iron_terms_acceptances
  user_id, terms_version_id, accepted_at, primary key (user_id, terms_version_id)

audit_logs  (existente, ganha team_id null)
```

**Migração dos dados atuais:**

- `owner` e `admin` → `admin_geral` (o antigo owner continua protegido por uma
  coluna `protected bool`);
- `mentor`, `member` e `viewer` → ficam com `active = false` e sem equipe até a
  Administração geral atribuir uma equipe e um papel pelo painel.

Assim nenhuma conta antiga ganha acesso indevido.

**Permissões no banco:**

- `revoke all on all tables in schema public from anon, authenticated`;
- `alter default privileges ... revoke` para tabelas futuras;
- RLS ligada em todas as tabelas, **sem políticas** para clientes (defesa em
  profundidade caso algum `grant` volte por engano).

## 8. Funções do servidor (a única porta de entrada)

Regras comuns a toda RPC: `security definer`, `set search_path = ''`, nomes
totalmente qualificados, `grant execute` só para `authenticated` (nunca `anon`).
Começam com `iron_require(...)`, que lê o perfil de `auth.uid()` e confere
`active` e o status da equipe, lançando `42501` se algo não confere. Toda ação
que muda algo grava em `audit_logs`.

**RPCs (PostgREST `/rest/v1/rpc/...`):**

| Função | Quem | Faz |
|---|---|---|
| `iron_me()` | todos | Perfil, papel, equipe (nome, status, vagas usadas/limite) e **termos pendentes de aceite**. Base do cache offline. |
| `iron_active_terms()` | público (`anon`) — única exceção | Texto e versão dos termos em vigor, para exibir no formulário. Só leitura. |
| `iron_accept_terms(ids[])` | todos | Registra o aceite das versões em vigor que cabem ao papel. Enquanto houver termo pendente, as demais RPCs recusam (`iron_require` confere). |
| `iron_team_members()` | técnico, estudante | Membros da própria equipe (estudante vê nomes, não e-mails). |
| `iron_set_student_active(user, bool)` | técnico | Suspende ou reativa um estudante da própria equipe. |
| `iron_request_more_seats(n, note)` | técnico | Cria um pedido de vagas. |
| `iron_admin_list_requests(status)` | admin geral | Fila de pedidos de equipe e de vagas. |
| `iron_admin_reject_request(id, note)` | admin geral | Recusa um pedido de equipe. |
| `iron_admin_list_teams()` | admin geral | Equipes, status, vagas, técnico. |
| `iron_admin_team_detail(team)` | admin geral | Membros e auditoria de uma equipe. |
| `iron_admin_set_seat_limit(team, n)` | admin geral | Muda X (não pode ficar abaixo das vagas ocupadas). |
| `iron_admin_set_team_status(team, status)` | admin geral | Suspende ou reativa uma equipe. |
| `iron_admin_transfer_member(user, team, role)` | admin geral | Move uma pessoa ou atribui equipe a uma conta antiga. |
| `iron_admin_set_profile_active(user, bool)` | admin geral | Suspende ou reativa qualquer conta (exceto as protegidas). |
| `iron_admin_publish_terms(kind, version, body)` | admin geral | Publica uma nova versão; todos que precisam dela aceitam de novo no próximo acesso. |

**Edge Functions** (para o que precisa da service role ou é público):

| Função | Quem | Faz |
|---|---|---|
| `submit-team-request` | **público** | Valida campos, verifica **captcha** (Cloudflare Turnstile, que o Supabase suporta nativamente) e **limita a taxa** por IP e por e-mail. Resposta sempre genérica ("pedido recebido"), sem revelar se o e-mail já existe. |
| `approve-team-request` | admin geral | Em uma transação: cria `iron_teams` com o X escolhido, convida o contato como `tecnico` (`inviteUserByEmail`), cria o perfil, marca o pedido como aprovado e audita. Se o convite falhar, desfaz a equipe. |
| `invite-member` (reescrita) | técnico → estudante da própria equipe; admin geral → técnico de qualquer equipe | Antes de convidar, chama a RPC interna `iron_reserve_seat(team)`, que trava a linha da equipe (`select ... for update`) e conta estudantes ativos + convites pendentes, garantindo o limite mesmo com cliques simultâneos. |
| `delete-member` (reescrita) | técnico (só estudantes da equipe); admin geral (qualquer conta não protegida) | Exclui a conta e libera a vaga. |

As Edge Functions validam o JWT, releem o perfil de quem chama com a service
role e nunca confiam em `team_id` ou `role` vindos do corpo da requisição
quando quem chama é técnico: a equipe é sempre a do próprio técnico.

## 9. Mudanças no app

- `src/auth/authApi.ts`: tipos `Role` e `Profile` novos (`team`), troca de
  `listProfiles` e `updateProfile` (que hoje acessam a tabela) por chamadas
  RPC; rótulos e descrições dos papéis em português.
- `src/auth/session.ts`: o cache offline guarda também o status da equipe; ao
  reconectar, `iron_me()` revalida tudo. Equipe suspensa ou conta inativa
  encerra o acesso offline.
- **Tela pública "Solicitar acesso para minha equipe"** (link na tela de login):
  o pedido de adesão da seção 9.1 em etapas (Equipe → Responsável → Uso →
  Termos → Revisão), com captcha e confirmação genérica ao enviar. Rascunho
  salvo no dispositivo para não perder o preenchimento.
- **Tela de aceite de termos** no primeiro acesso de cada pessoa e após nova
  versão: mostra os termos que cabem ao papel e só libera o app depois do aceite.
- **Painel da Administração geral** (novo item no menu da conta), com três abas:
  - **Pedidos:** fila; ao aprovar, escolhe X, com o número informado como
    sugestão;
  - **Equipes:** lista, vagas, suspender, transferir;
  - **Auditoria.**
- **"Minha equipe" para o técnico** (substitui o `MembersDialog` atual):
  - contador "7 de 10 vagas";
  - convidar estudante, desativado quando lotado;
  - suspender ou excluir estudante;
  - "Pedir mais vagas".
- **Estudante:** vê "Minha equipe" só para leitura (nomes e papéis).
- Rótulos de autoria nos registros de manutenção continuam como hoje.

### 9.1 Pedido de adesão (o que a equipe preenche)

1. **Equipe:** nome, número FTC, temporada atual, desde quando existe,
   instituição, tipo de instituição, cidade/UF, número estimado de estudantes.
2. **Responsável (futuro técnico):** nome, e-mail, telefone, vínculo com a
   equipe; declara ser maior de idade.
3. **Uso:** para que pretende usar o IRONLab, hardware que a equipe usa, como
   conheceu, observações.
4. **Termos:** leitura e aceite de cada termo em vigor, mais as declarações:
   - as informações enviadas são verdadeiras;
   - o responsável é maior de idade e responde pelas contas dos estudantes;
   - obterá a autorização dos pais ou responsáveis para estudantes menores de
     idade antes de convidá-los;
   - avisará o IRONLab quando um estudante deixar a equipe.
5. **Revisão e envio.**

O que é salvo como aceite é a versão exata (id + hash) de cada termo e o texto
de cada declaração, para que haja prova do que foi aceito.

## 10. Documentação a escrever

> **Redigido em 2026-12-02:** `docs/termos/` contém a versão 1.0 (minuta) de todos os documentos abaixo, mais o **modelo de Autorização dos Pais ou Responsáveis** e o **Formulário de Adesão** com os campos finais, que substitui a lista da seção 9.1 onde houver diferença. Também estão lá a fundamentação legal (`README.md`) e o checklist antes da publicação. Impactos no sistema:
> - guardar **registros de acesso por 6 meses** (Marco Civil, art. 15);
> - o pedido ganha os campos *faixa etária dos estudantes* e *a instituição autorizou?*;
> - cada termo é registrado com hash SHA-256.

- **Termos** (Markdown em `docs/termos/`, carregados como primeira versão de
  `iron_terms_versions` pela migração):
  - `termos-de-uso.md`: quem pode usar, contas individuais e intransferíveis,
    uso permitido, suspensão e encerramento, ausência de garantia, alterações
    dos termos;
  - `politica-de-privacidade.md` (LGPD): quais dados são coletados (nome,
    e-mail, registros de manutenção e telemetria do robô), finalidade, base
    legal, onde ficam (Supabase), por quanto tempo, direitos do titular,
    tratamento de dados de menores (consentimento dos pais via técnico,
    art. 14), contato;
  - `termo-de-responsabilidade-do-tecnico.md`: gestão das vagas e contas da
    equipe, consentimento dos responsáveis, remoção de quem sair, comunicação
    de incidentes.

  Os textos são uma **minuta**: devem ser revisados por alguém com formação
  jurídica antes da publicação. Os campos em aberto (nome do controlador dos
  dados, e-mail de contato, foro) ficam marcados como `[PREENCHER]`.

- `docs/equipes/como-solicitar-acesso.md` (público, linkado no formulário):
  - quem pode pedir (o técnico ou responsável adulto da equipe);
  - dados necessários e o que acontece depois (prazo, e-mail de convite);
  - papéis e o que cada um pode;
  - como funcionam as vagas e como pedir mais;
  - regras de uso;
  - dados pessoais coletados e responsabilidade do técnico pelo consentimento
    de estudantes menores de idade (LGPD).
- `docs/equipes/guia-administracao.md` (interno):
  - como analisar um pedido (checklist, por exemplo conferir o número FTC);
  - como aprovar e escolher X, recusar com motivo, suspender, transferir e
    trocar o técnico;
  - como ler a auditoria;
  - como publicar a migração e as funções.
- Atualizar `docs/user-management.md` e `docs/autenticacao.md` para o modelo
  novo.

## 11. Testes e verificação

- **Matriz de permissões no banco:** roda contra o Supabase local
  (`supabase start`). Para cada papel (anônimo, estudante, técnico, técnico de
  outra equipe, admin geral, conta suspensa, equipe suspensa) e cada
  RPC/tabela, verifica permitido ou negado. Inclui o teste de que o acesso
  direto a qualquer tabela via REST falha.
- **Corrida de vagas:** N convites simultâneos com 1 vaga → exatamente 1 sucesso.
- **Formulário público:** sem captcha → recusado; e-mail repetido → mesma
  resposta genérica.
- Testes Vitest para o cliente (`authApi`, cache offline com equipe suspensa).
- CI: os testes de banco rodam no GitHub Actions com o Supabase CLI.

## 12. Deixado para quem constrói

- Formato exato das respostas das RPCs e dos códigos de erro amigáveis
  (seguir o padrão de mensagens de `authApi.ts`).
- Ferramenta de teste de SQL (pgTAP ou script Node contra o Supabase local).
- Layout das telas novas, dentro do design system da v0.31.
- Valores de limite de taxa do formulário público.

## 13. Pré-requisitos de implantação

- Revisão jurídica e preenchimento dos `[PREENCHER]` nos termos antes de abrir
  o formulário ao público.

- Projeto Supabase de homologação para validar a migração antes da produção.
- Cloudflare Turnstile configurado em Authentication → Attack Protection.
- Endereço do app em Authentication → URL Configuration (já documentado).
