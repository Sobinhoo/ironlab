# Edição em tempo real sem conflitos — design

**Data:** 2026-12-02 · **Projeto 2 de 3** (1: equipes e permissões, concluído na v0.32 · 3: proteção do app desktop)

## 1. Intenção

Hoje cada robô vive só no dispositivo de quem o criou. Duas pessoas da mesma equipe não conseguem trabalhar no mesmo mapa, e copiar arquivos gera versões divergentes. O usuário pediu, com as palavras dele: resolver **conflitos** e a **falta de alterações em tempo real com várias pessoas da mesma equipe**, com mais segurança.

Objetivo: os robôs da equipe ficam no servidor. Várias pessoas editam o mesmo mapa ao mesmo tempo e veem as mudanças umas das outras em segundos, sem conflito de "versão" e sem perder trabalho, inclusive quando alguém editou **sem internet**, no Wi-Fi do robô, e reconecta depois.

## 2. Objetivos

1. Robôs da equipe guardados no Supabase, acessíveis só a membros ativos da equipe (técnico e estudantes), pelas mesmas regras do projeto 1 (`iron_require`).
2. Edição simultânea sem conflito: o robô é dividido em **entidades** (hub, motor ou servo, cabo, atuador, registro de manutenção, dados do robô). Mudanças em entidades diferentes, ou em campos diferentes da mesma entidade, nunca se sobrepõem.
3. Tempo real: cada mudança aceita pelo servidor é transmitida em segundos a quem está com o robô aberto.
4. Offline primeiro: edições sem internet ficam guardadas e são enviadas ao reconectar, mesclando com o que os colegas fizeram nesse meio-tempo.
5. Presença: mostrar quem mais está com o mesmo robô aberto.
6. Levar um robô local para a equipe ("Enviar para a equipe"). Robôs locais continuam funcionando como antes.
7. Segurança no padrão da v0.32: tabelas fechadas, só funções do servidor; canal de tempo real **privado**, autorizado no banco.

## 3. Fora do escopo

- Edição colaborativa de texto caractere a caractere (CRDT de texto). Campos de texto seguem "o último a salvar vence", por campo.
- Telemetria ao vivo e sessões de teste na nuvem. Continuam locais; a telemetria vem do Wi-Fi do robô.
- Acesso da Administração geral aos robôs das equipes. Fica para uma versão futura, com auditoria.
- Histórico navegável de versões do robô. O desfazer/refazer local continua.

## 4. Anti-objetivos

- Perder uma edição feita offline porque outra pessoa salvou antes.
- Uma pessoa de outra equipe receber, mesmo pelo canal de tempo real, qualquer dado do robô.
- Tabela de robôs exposta à chave pública.
- O app travar ou bloquear a edição enquanto espera o servidor.

## 5. Decisões (do designer; o usuário pediu "faça tudo")

| Tema | Decisão | Por quê |
|---|---|---|
| Modelo de sincronização | **Sincronização por diferenças de estado com "sombra"** (differential sync), mais **merge patch JSON (RFC 7386) por entidade** | Cada cliente guarda a última versão confirmada pelo servidor (a sombra). O que mudou desde ela vira patches por entidade. Patches em chaves diferentes se combinam; na mesma chave, vale a última aceita pelo servidor. Funciona igual online e offline, e é simples de testar com funções puras. |
| Alternativas descartadas | CRDT completo (Yjs) e travas por entidade | O Yjs traria uma dependência grande e um formato binário difícil de validar e autorizar no servidor. Travas atrapalhariam o uso offline, que é o caso comum no Wi-Fi do robô. |
| Exclusão × edição simultânea | **A exclusão vence.** Um patch numa entidade apagada é ignorado | É previsível e evita "ressuscitar" um motor removido. |
| Ordem | Número de sequência (`seq`) por robô, crescente no servidor | Permite pedir "tudo depois de N" após uma queda de conexão. |
| Transporte | RPC para gravar; **Realtime Broadcast em canal privado** `robot:<id>` para avisar; `realtime.send` chamado pela própria função de gravação | Mantém as tabelas fechadas. O canal privado é autorizado por política em `realtime.messages`. |
| Cliente de tempo real | `@supabase/supabase-js` 2.49.4, usado **só** para Realtime | O protocolo de websocket é complexo; o resto do app continua com o cliente REST próprio. |
| Granularidade | Entidades: `meta` (nome do robô e configuração FTC), `node:<id>`, `edge:<id>`, `actuator:<id>` (encoder e telemetria salva), `record:<id>` (registro de manutenção, com `actuatorId`) | Cada registro de manutenção vira uma entidade separada. Assim, dois estudantes registrando ocorrências ao mesmo tempo no mesmo motor não se atrapalham. |
| Campos transitórios do React Flow | Removidos antes do diff (`selected`, `dragging`, `measured`, `width`/`height` calculados) | Não geram tráfego nem conflito. |
| Quem pode | Técnico e estudantes: ler e editar. Técnico: arquivar o robô da equipe. | Coerente com os papéis do projeto 1. |
| Limites | Robô até 2 MB; lote de até 500 operações; até 50 robôs ativos por equipe | Evita abuso e respeita o plano gratuito. |

## 6. Modelo de dados

```
iron_robots
  id uuid pk (= robot.id do app)
  team_id → iron_teams
  name text (1..120)
  seq bigint default 0
  archived boolean default false
  created_by, created_at, updated_by, updated_at

iron_robot_entities
  robot_id → iron_robots on delete cascade
  kind text check in ('meta','node','edge','actuator','record')
  entity_id text (1..200)
  data jsonb            -- null quando deleted
  deleted boolean default false
  rev bigint            -- seq do robô em que mudou por último
  updated_by, updated_at
  primary key (robot_id, kind, entity_id)
  index (robot_id, rev)
```

## 7. Funções do servidor

Todas usam `iron_require(array['tecnico','estudante'])` e conferem que o robô é da equipe de quem chama.

| Função | Faz |
|---|---|
| `iron_robots_list()` | Robôs não arquivados da equipe: `{id, name, seq, updated_at, updated_by_name}`. |
| `iron_robot_create(p_id uuid, p_name text, p_entities jsonb)` | Cria o robô com as entidades iniciais ("Enviar para a equipe"). Se o id já existir em outra equipe → 42501; na mesma → P0001. |
| `iron_robot_pull(p_robot uuid, p_since bigint)` | `{seq, entities:[{kind,id,data,deleted,rev}]}` com `rev > p_since` (`p_since = 0` traz o estado completo, sem as apagadas). |
| `iron_robot_push(p_robot uuid, p_ops jsonb)` | Aplica os patches em uma transação: trava o robô, `seq += 1`, aplica cada op (`patch`: merge patch sobre o dado atual, ou cria; `delete`: marca como apagada), grava `rev = seq`, confere o tamanho total e publica `{seq, entities, by}` em `robot:<id>` via `realtime.send`. Devolve `{seq, entities}`. Ops em entidades apagadas são ignoradas. |
| `iron_robot_archive(p_robot uuid)` | Só o técnico. Auditoria `robot.archive`. |
| `iron_can_access_robot_topic(p_topic text)` | Usada pela política de `realtime.messages`: o tópico `robot:<uuid>` só pode ser lido e ter presença por membros ativos da equipe do robô. |
| `public.iron_jsonb_merge_patch(a jsonb, b jsonb)` | RFC 7386 (interna). |

## 8. Cliente

- `src/sync/entities.ts` (puro): `toEntities(project)`, `fromEntities(entities, base)`, `diffEntities(shadow, current) → ops`, `applyOps(entities, ops)`, `mergePatch` e `createMergePatch` (RFC 7386).
- `src/sync/robotSync.ts`: a máquina de sincronização de um robô. Guarda a sombra e o `seq` no localStorage (por conta e por robô), envia as diferenças com fila de uma requisição por vez, aplica as mudanças remotas fazendo *rebase* das edições locais pendentes e repete o envio ao voltar a conexão.
- `src/sync/realtime.ts`: canal privado com o token da sessão, presença e reconexão.
- `useProject`: um robô pode ser **local** ou **da equipe** (`robot.teamRobot = true`). Para robôs da equipe, o salvamento automático também alimenta a sincronização, e as mudanças remotas atualizam o estado do mapa sem apagar o desfazer local.
- Interface:
  - em **Projetos**, a seção "Robôs da equipe" e a ação "Enviar para a equipe" para o robô local aberto;
  - na barra superior, o indicador de sincronização ("Sincronizado", "Enviando…", "Offline: N alterações pendentes") e os avatares de quem está com o robô aberto.

## 9. Testes

- **Vitest (funções puras):**
  - mesclagem RFC 7386;
  - ida e volta `toEntities` / `fromEntities`;
  - diff só com o que mudou;
  - duas edições concorrentes em campos diferentes do mesmo nó convergem;
  - exclusão vence edição;
  - *rebase* de edição local pendente sobre mudança remota.
- **pgTAP:**
  - permissões: outra equipe recebe 42501; anônimo é recusado; o invariante de funções da v0.32 passa a incluir as novas;
  - push incrementa `seq` e aplica o merge;
  - pull traz só o que mudou depois de N;
  - exclusão vence;
  - limite de tamanho;
  - política de tópico.
- **Integração (`tests/integration`):** dois clientes empurram patches concorrentes no mesmo robô e convergem para o mesmo estado.

## 10. Implantação

- O Realtime precisa estar ligado (padrão do Supabase).
- Migração nova `2026120300090x_iron_robots.sql`, aplicada na homologação e testada de ponta a ponta antes da produção.
