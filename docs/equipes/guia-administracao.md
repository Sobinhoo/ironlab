# Guia da Administração geral

Uso interno. A Administração geral aprova equipes, define vagas, acompanha a auditoria e publica os termos. Tudo é feito em **menu da conta → Administração**. O número ao lado do item indica pedidos pendentes.

## Analisar um pedido de adesão (aba Pedidos)

Antes de aprovar, confira:

1. O **número FTC** existe e corresponde ao nome da equipe, no site oficial da *FIRST*.
2. O **e-mail e o vínculo** do responsável são plausíveis. Um domínio da instituição ajuda, mas não é obrigatório.
3. O **número de vagas** pedido é compatível com o tamanho típico de uma equipe FTC.
4. Não há outra equipe aprovada com o **mesmo número FTC**. O sistema também impede isso.

Depois, escolha uma ação:

- **Aprovar:** defina as **vagas de estudante**. A sugestão é a quantidade informada no pedido. O sistema cria a equipe e envia ao responsável o e-mail de convite como **técnico**.
- **Recusar:** o motivo é obrigatório e fica registrado. O sistema **não envia e-mail** de recusa, então avise o responsável pelo e-mail informado no pedido.

**Pedidos de vagas** aparecem na mesma lista. Para aprovar, defina o novo limite total.

**Convites pendentes:** quem foi convidado e ainda não entrou aparece com o selo "convite pendente". O técnico pode **reenviar o convite**. Convites não aceitos em **7 dias** são removidos automaticamente, e a vaga é liberada (a remoção fica na auditoria como "Convite expirado").

## Equipes (aba Equipes)

| Ação | Como | Efeito |
|---|---|---|
| Alterar vagas | Abra a equipe → "Vagas" → Salvar | Não pode ficar abaixo das vagas ocupadas. |
| Suspender equipe | Abra a equipe → "Suspender equipe" | Todos os integrantes perdem o acesso na próxima verificação com o servidor (ao entrar ou reconectar). Um computador que esteja sem internet mantém o acesso offline até reconectar, por no máximo 7 dias. Nada é apagado. |
| Reativar equipe | "Reativar equipe" | O acesso volta. |
| Suspender ou reativar uma pessoa | Lista de integrantes | Contas protegidas não podem ser suspensas. |
| Transferir uma pessoa | "Mover para…" + papel | A pessoa sai da equipe antiga; o histórico continua com o nome dela. |
| Trocar o técnico | Suspenda o técnico atual e depois **convide** o novo (o formulário aparece quando não há técnico ativo) ou **mova** uma conta existente como técnico | Há no máximo um técnico ativo por equipe. |
| Contas sem equipe | Seção abaixo da tabela | São as contas anteriores às equipes. Ficam bloqueadas até você atribuir uma equipe e um papel. |

## Segurança (aba Segurança)

Aqui a Administração acompanha os **aparelhos conectados** de cada equipe e a **verificação em duas etapas** das contas.

**Regras gerais**

- **Aparelhos por conta (padrão):** quantos aparelhos (computadores, celulares, navegadores) cada conta pode manter conectados ao mesmo tempo. O padrão é **3**, de 1 a 20. Aparelhos sem uso há 30 dias deixam de contar. Quando a conta está no limite, o aparelho novo mostra a lista dos outros e a pessoa escolhe qual desconectar.
- **Exigir aparelho registrado:** recusa sessões que não registraram o aparelho, ou seja, de versões do app anteriores à 0.40. Ligue **depois** que as equipes atualizarem o app para computador (o site se atualiza sozinho). A linha "contas entraram sem registrar o aparelho nos últimos 7 dias" mostra quantas ainda usam versão antiga. Para ligar, a sua própria sessão precisa estar num aparelho registrado.

**Tabela das equipes:** limite de aparelhos (com a marca "próprio" quando a equipe tem um limite só dela), quantos integrantes usam a verificação em duas etapas, aparelhos ativos, integrantes no limite, aparelhos barrados nos últimos 30 dias e integrantes que entraram de **5 ou mais redes** diferentes em 7 dias, um sinal de conta compartilhada.

**Ao abrir uma equipe** (a consulta fica na auditoria):

| Ação | Como | Efeito |
|---|---|---|
| Limite próprio da equipe | "Aparelhos por conta" → Salvar limite | Vale para todos os integrantes. "Usar o padrão" volta ao limite geral. |
| Desconectar um aparelho | "Desconectar" na linha do aparelho | A sessão daquele aparelho termina na hora; a pessoa precisa da senha para voltar. |
| Remover a verificação em duas etapas | "Remover duas etapas" no integrante | Para quem perdeu o celular do autenticador. **Confirme a identidade antes** (por exemplo, com o técnico). A pessoa entra só com a senha e ativa de novo em Minha conta → Segurança. Não vale para a própria conta nem para contas protegidas. |

As redes aparecem com o fim do IP oculto (ex.: `189.4.2.*`). Cada pessoa vê os próprios acessos completos em **Minha conta → Acessos**.

Recomende a verificação em duas etapas a técnicos e à própria Administração: o app mostra um lembrete no avatar dessas contas enquanto ela estiver desligada.

## Auditoria e termos (aba Auditoria e termos)

- **Auditoria:** são os últimos 200 eventos, com filtro por equipe. Ficam registrados aprovações, recusas, convites, exclusões, suspensões, transferências, mudanças de vagas, aceites e publicação de termos, além de aparelhos conectados, barrados e desconectados, ativação e remoção da verificação em duas etapas e mudanças nas regras de segurança.
- **Publicar nova versão de um termo:** escolha o termo, informe a versão (ex.: 1.1) e cole o texto completo em Markdown.
  - Depois da publicação, **todos** os que precisam daquele termo terão de aceitá-lo de novo, e o uso fica bloqueado até o aceite.
  - Destaque no texto as mudanças que reduzam direitos ou ampliem o uso de dados.
  - Atualize também o arquivo em `docs/termos/`.

## Relatório (aba Relatório)

Escolha o período (temporada atual, últimos 30 ou 90 dias, todo o histórico ou datas livres) e clique em **Gerar relatório**. Ele traz:

- **Resumo:** equipes no IRONLab e ativas, equipes que entraram, pedidos recebidos, aprovados e recusados, estudantes, acessos e registros de auditoria do período.
- **Equipes que entraram no período:** data, número FTC, instituição, cidade, técnico e quem aprovou.
- **Todas as equipes:** situação, técnico, estudantes (ativos/total), vagas, robôs, acessos e pessoas que entraram no período, e último acesso.
- **Pedidos de adesão e de vagas** recebidos ou analisados no período, com o motivo das recusas.
- **Auditoria** do período (até os 5.000 eventos mais recentes). As consultas da própria Administração ficam de fora, a não ser que você marque a opção para incluí-las.

**Gerar PDF** abre a janela de impressão: escolha **Salvar como PDF**. Os botões de CSV baixam as tabelas de equipes, pedidos e auditoria para o Excel.

O relatório não traz e-mails, telefones nem IPs, para poder ser impresso e repassado. Cada geração fica registrada na auditoria ("Relatório da administração gerado").

## Robôs da equipe

Cada equipe pode ter até 50 robôs ativos no servidor, de até 2 MB cada. Os membros editam juntos em tempo real (veja [Editar o robô em equipe](edicao-em-equipe.md)). O técnico pode arquivar um robô. A Administração geral não abre robôs pelo aplicativo; se precisar consultar um robô por um pedido da equipe, use o SQL Editor e registre o motivo.

O tempo real usa o **Realtime** do Supabase com canais privados (`robot:<id>`). Em **Project Settings → Realtime**, deixe desligada a opção que permite canais públicos ("Allow public access"), para que só canais com autorização funcionem.

> No plano gratuito, o Supabase pausa o projeto depois de uma semana sem uso. Enquanto estiver pausado, o app mostra **Offline** e guarda as edições no dispositivo. Reative o projeto no painel.

## Tarefas, diário e trilha das equipes

Cada equipe tem um quadro de tarefas (até 2.000), um diário de engenharia (até 3.000 registros) e o progresso de cada integrante na trilha de aprendizagem. Só os integrantes da equipe veem esses dados; o técnico revisa o diário e acompanha a trilha. A Administração geral não abre o quadro nem o diário pelo aplicativo, mas pode estudar a trilha com a própria conta. Detalhes em [Tarefas, Diário e Trilha](trabalho-em-equipe.md).

Ao excluir uma equipe pelo SQL Editor, as tarefas, o diário e o progresso dela vão junto. Ao excluir uma pessoa, o progresso dela na trilha é apagado; as tarefas e os registros que ela criou continuam na equipe.

## Implantação (Supabase)

Faça **primeiro em um projeto de homologação**. Os passos, em ordem:

1. **Termos finais:** preencha todos os `[PREENCHER]` em `docs/termos/` (com revisão jurídica) e rode `npm run terms:build`. Esse comando gera a versão final de `supabase/migrations/20261203000600_iron_terms_v1.sql`. Enquanto houver `[PREENCHER]`, só `npm run terms:build -- --draft` funciona, e os termos aparecem como "1.0-minuta".
2. **Vincular o projeto:** `npx supabase@2 login` e `npx supabase@2 link --project-ref <ref>`.
3. **Extensões:** em Dashboard → Database → Extensions, habilite **pg_cron**, se a migração não conseguir.
4. **Banco:** `npx supabase@2 db push`. A migração `20261001000000_base.sql` reproduz o que já existe em produção. Marque-a como aplicada antes do push, para ela não rodar de novo:
   ```bash
   npx supabase@2 migration repair --status applied 20261001000000
   ```
   A migração `20261203000000` **aborta** se as tabelas `iron_*` antigas tiverem dados.
5. **Edge Functions:**
   ```bash
   npx supabase@2 functions deploy submit-team-request --no-verify-jwt
   npx supabase@2 functions deploy approve-team-request
   npx supabase@2 functions deploy invite-member
   npx supabase@2 functions deploy delete-member
   ```
6. **Segredos das funções:**
   ```bash
   npx supabase@2 secrets set TURNSTILE_SECRET=...
   ```
   `IP_HASH_SALT` (texto aleatório longo) é opcional: sem ele, o sal do hash do IP é a chave de serviço do projeto.
   Nunca defina `TURNSTILE_VERIFY_URL` em produção.
7. **E-mail (obrigatório):** em Authentication → SMTP Settings, configure um **SMTP próprio**, como um provedor de e-mail transacional. O envio padrão do Supabase serve só para testes: ele tem limite baixo por hora e, segundo a documentação, só entrega para os membros do projeto. Sem SMTP próprio, aprovações e convites falham com "Não foi possível enviar o convite agora". Confira o limite atual na documentação do Supabase.
8. **Auth:**
   - em Authentication → Providers → Email, **desligue** "Allow new users to sign up";
   - em URL Configuration, preencha Site URL e Redirect URLs com os endereços do app.
9. **Cloudflare Turnstile:** crie o widget e troque as chaves seguindo [Configurar o Cloudflare Turnstile](configurar-cloudflare-turnstile.md).
10. **Teste em homologação:**
   - envie um pedido;
   - aprove;
   - entre como técnico, aceite os termos e convide até lotar;
   - suspenda a equipe.

**Nunca** rode `supabase test db --linked` contra um projeto real: os utilitários de teste (`supabase/tests/000_helpers.sql`) criariam funções que inserem usuários. Os testes são só para o banco local.

As contas antigas (`owner` e `admin`) viram Administração geral, e o `owner` fica protegido. As demais ficam em "Contas sem equipe".

## Produção

- Projeto Supabase de produção: ref. `avdlxtbbswwkoywsldcm` (us-east-1).
- Implantado em 3 de dezembro de 2026: migrações `20261001000000` (base, marcada como aplicada) até `20261203000900`, com o histórico alinhado às versões dos arquivos; termos **1.0** em vigor (conferidos por SHA-256 com `docs/termos/`).
- Backup dos dados anteriores (perfis e auditoria) feito antes da migração. A conta `owner` virou **Administração geral protegida**; não havia outras contas.
- Edge Functions publicadas: `submit-team-request` (sem JWT), `approve-team-request`, `invite-member`, `delete-member`.
- Limpeza diária `iron-purge` (pg_cron, 03:17 UTC).
- App web: **https://ironlab-sand.vercel.app** (projeto `ironlab` na Vercel, ligado ao GitHub: cada push no `main` publica de novo; `vercel.json` com CSP, HSTS e bloqueio de iframe). É para ele que apontam os links de convite e de redefinição de senha, inclusive os enviados a partir do desktop.
- Instalador Windows: o workflow **IRONLab - Windows Desktop** compila com o endereço e a chave pública da produção e com o site (`VITE_PUBLIC_WEB_URL`). Para gerar só o instalador: aba **Actions → IRONLab - Windows Desktop → Run workflow** (o arquivo sai como artefato do run). Para um link público: **Releases → Draft a new release**, tag nova `v<versão>` no `main`, marque **Set as a pre-release** e publique; o workflow compila e anexa os instaladores à release em cerca de 15 minutos. No desktop, o pedido de adesão abre no navegador.
- Alertas do painel de segurança que são **esperados**: "RLS Enabled No Policy" (as tabelas são fechadas de propósito) e "Security Definer Function Executable" (o app só chama funções, e cada uma confere conta, equipe, papel e termos com `iron_require`).

Pendências de painel (feitas por quem administra, nunca pelo chat):

1. Edge Functions → Secrets: `TURNSTILE_SECRET` (obrigatório) com a **Secret Key** do widget real, feito em 3 de dezembro de 2026. `IP_HASH_SALT` é opcional desde a 0.35.
2. Authentication → SMTP Settings: SMTP próprio (por exemplo, Brevo).
3. Authentication → Providers → Email: desligar "Allow new users to sign up".
4. Authentication → URL Configuration: Site URL e Redirect URLs com o endereço do app web.
5. Authentication → Attack Protection: ligar a proteção contra senhas vazadas.
6. Cloudflare Turnstile: widget real em uso desde 3 de dezembro de 2026 (Site Key na Vercel, Secret Key no Supabase). As duas chaves precisam ser do mesmo widget, o widget precisa ter o hostname `ironlab-sand.vercel.app`, e o site precisa ser republicado depois de trocar a Site Key. Passo a passo e erros comuns: [Configurar o Cloudflare Turnstile](configurar-cloudflare-turnstile.md).

Roteiro da bateria de testes: [docs/testes/roteiro-de-testes.md](../testes/roteiro-de-testes.md).

## Homologação

- Projeto Supabase **`ironlab-homolog`** (ref. `dwqgqxcxotrvzaepglrc`, us-east-1, plano gratuito).
- Migrações aplicadas na mesma ordem da produção, com o histórico (`supabase_migrations.schema_migrations`) alinhado às versões dos arquivos de `supabase/migrations/`.
- Edge Functions publicadas: `submit-team-request` (sem JWT), `approve-team-request`, `invite-member`, `delete-member`.
- Segredos: `TURNSTILE_SECRET` com a chave **de teste** da Cloudflare (`1x0000000000000000000000000000000AA`, que sempre aprova os tokens da Site Key de teste) e `IP_HASH_SALT`.
- E-mail: SMTP do **Brevo** (`smtp-relay.brevo.com`), remetente confirmado no Brevo. Na produção, prefira um domínio próprio (por exemplo, com o Resend), para os convites não caírem no spam.
- Cadastro aberto desligado.
- Robôs da equipe (0.33): migração `20261203000900_iron_robots` aplicada em 2 de dezembro de 2026; teste em transação desfeita confirmou criar, mesclar, buscar, canal autorizado e transmissão pelo Realtime.
- Conta de teste da Administração: `admin@homolog.ironlab.test`. Troque a senha pelo painel, em Authentication → Users, se for usar a homologação com outras pessoas.

### Teste de ponta a ponta (2 de dezembro de 2026)

- Cadastro aberto recusado (`signup_disabled`). Tabelas e funções internas recusadas para a chave pública.
- Pedido de adesão com captcha → 200; sem captcha → 403.
- Aprovação → 200, com o convite enviado pelo SMTP. Com o SMTP falhando, a resposta foi a mensagem neutra (502), sem usuário nem equipe pela metade.
- Técnico com termos pendentes → bloqueado. Depois do aceite, os convites até lotar deram 200 / 200 / 200 / 409.
- Reconvite não apagou a conta. Reenvio → 200.
- Técnico convidando técnico → 403. Técnico chamando função da Administração → 403.
- Exclusão liberou a vaga. Pedido de vagas → 200.
- Equipe suspensa bloqueou o técnico. A auditoria registrou todos os passos.
