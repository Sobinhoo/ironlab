# Histórico de versões

## 0.41.0 — dezembro de 2026

### Tarefas (nova área, tecla `6`)
- **Quadro da equipe** com três colunas: A fazer, Em andamento e Concluídas. Cada tarefa tem título, detalhes, área (Mecânica, Elétrica, Programação, Estratégia, Divulgação, Documentação ou Geral), prioridade, responsável e prazo.
- **Mover** arrastando o cartão ou pelos botões Começar, Concluir, A fazer e Reabrir. No celular, uma coluna por vez, escolhida no seletor do alto.
- **Prazos** com "Vence hoje", "Vence amanhã" e "Atrasada há N dias"; resumo com tarefas abertas, atrasadas e com você.
- Filtros **Todas / Comigo**, por área e por texto. As concluídas mostram as 20 mais recentes e **Mostrar todas**.
- Qualquer integrante cria, edita e move; excluir, só quem criou ou o técnico. Quem foi convidado e ainda não entrou já pode receber tarefas.

### Diário de engenharia (nova área, tecla `7`)
- Registros com data, categoria, duração, objetivo, o que foi feito e o que aprendemos, próximos passos e participantes.
- Lista por mês com as horas de trabalho somadas; filtros por período (temporada, 30 ou 90 dias, tudo), categoria e texto.
- **Revisão do técnico:** "Marcar como revisado" e o filtro **A revisar**. Se o autor mudar um registro revisado, ele volta para "A revisar".
- **PDF** do período para o portfólio de engenharia, com resumo (registros, horas, pessoas e revisados) e a identidade do IRONLab e da IronHide, e **CSV** para o Excel.
- O autor ou o técnico editam e excluem.

### Trilha de aprendizagem (nova área, tecla `8`)
- Dez lições curtas (Control Hub e Expansion Hub, bateria e energia, configuração do robô, motores e encoders, servos, fiação, OpModes e partidas, telemetria e diagnóstico, manutenção preventiva e diário de engenharia), cada uma com quiz de 4 perguntas e explicações.
- 70% ou mais conclui a lição; vale a melhor nota e dá para refazer.
- O técnico acompanha a nota de cada integrante em **Progresso da equipe**.

### Para as três áreas
- Atualização automática a cada 30 segundos com a tela aberta e ao voltar para a janela, além do botão de atualizar.
- **Edição simultânea:** se outra pessoa salvou a mesma tarefa ou o mesmo registro antes, o app avisa e deixa escolher entre ver a versão atual ou manter a sua.
- **Sem internet**, mostra a última cópia baixada, só para leitura. Ao sair da conta, a cópia é apagada do aparelho.
- Na paleta de comandos (`Ctrl K`) e, no celular, no botão **Mais**.

### Correções
- Canal em tempo real do robô: uma falha ao abrir a conexão (por exemplo, com o servidor ainda subindo) sempre leva a uma nova tentativa. Antes, onde o sistema avisava só o erro, o canal podia ficar parado em "conectando". Era a causa das falhas ocasionais do teste de tempo real no CI.

### Servidor
- Migração `20261204000300_iron_team_work`: tabelas de tarefas, diário e progresso da trilha, fechadas ao app; funções que conferem conta, equipe, papel, verificação em duas etapas e aparelho; detecção de edição simultânea; limites de 2.000 tarefas e 3.000 registros por equipe. Testes pgTAP em `150_team_work`.

## 0.40.0 — dezembro de 2026

### Verificação em duas etapas
- **Minha conta → Segurança:** ativação com qualquer aplicativo autenticador (Google Authenticator, Microsoft Authenticator, 2FAS, Authy…), lendo o QR code ou digitando a chave. Com ela ativa, todo login pede o código de 6 dígitos.
- Recomendada para técnicos e para a Administração: enquanto estiver desligada, o avatar dessas contas mostra um lembrete.
- Quem perdeu o celular do autenticador pede à Administração geral para remover a verificação; a conta volta a entrar só com a senha.
- No servidor, as funções do app e as Edge Functions recusam sessões que ainda não confirmaram o código, mesmo com a senha certa.

### Aparelhos conectados
- Cada login registra o aparelho (navegador, app para computador ou app instalado no celular). O aparelho guarda um identificador aleatório; o servidor guarda só o hash.
- **Limite de aparelhos por conta:** 3 por padrão, ajustável pela Administração para cada equipe. No limite, o aparelho novo mostra os outros e a pessoa escolhe qual desconectar. Aparelhos sem uso há 30 dias deixam de contar.
- **Minha conta → Segurança:** lista dos aparelhos com último uso e rede, **Desconectar** e **Sair de todos os outros aparelhos**.
- Aparelho desconectado perde a sessão na hora e volta ao login com o aviso "Este aparelho foi desconectado".
- **Sair** passa a encerrar só a sessão deste aparelho e a liberar a vaga dele; os outros aparelhos continuam conectados.

### Histórico de acessos
- **Minha conta → Acessos:** acessos dos últimos 90 dias com aparelho e rede, e os eventos de segurança da conta (aparelho conectado, barrado ou desconectado; verificação em duas etapas ativada, desativada ou removida).

### Administração → Segurança (nova aba)
- Tabela das equipes: limite de aparelhos, quantos integrantes usam a verificação em duas etapas, aparelhos ativos, integrantes no limite, aparelhos barrados em 30 dias e integrantes que entraram de 5 ou mais redes em 7 dias (sinal de conta compartilhada).
- Em cada equipe: limite próprio de aparelhos, aparelhos de cada integrante com **Desconectar**, e **Remover duas etapas** para quem perdeu o celular. As redes aparecem com o fim do IP oculto.
- Regras gerais: limite padrão de aparelhos e **Exigir aparelho registrado**, que recusa versões do app anteriores à 0.40 (desligado por padrão; ligue depois que as equipes atualizarem o app para computador).
- Tudo fica na auditoria, inclusive cada consulta aos aparelhos de uma equipe.

### Servidor
- Migração `20261204000200_iron_security`: aparelhos ligados à sessão do Supabase Auth, limite por conta travado contra logins simultâneos, conferência do código e do aparelho em `iron_require`, histórico de acessos por sessão e limpeza de aparelhos sem uso há 6 meses.
- As Edge Functions de convite, exclusão de integrante e aprovação de pedidos aplicam a mesma conferência (`iron_session_check`).

## 0.39.0 — dezembro de 2026

### Cores do mapa por equipe
- **Minha equipe → Cores do mapa:** o técnico escolhe uma paleta pronta (IRONLab, Azul-marinho, Oceano, Roxo, Vinho, Amarelo, Grafite) ou ajusta cinco cores: fundo do mapa, pontos da grade, cabos, cartões e destaque da equipe.
- **Prévia ao vivo** antes de salvar. As cores valem só para o mapa da própria equipe; estudantes veem a prévia e a paleta em uso.
- **Proteção da leitura e dos alertas:** cores que deixariam o texto ilegível, cabos ou grade invisíveis, ou um destaque parecido com o vermelho de conflitos ou o âmbar de alertas não podem ser salvas.
- **Identidade preservada:** a marca IRONLab, o crédito "um projeto da IronHide · FTC 26956" no canto do mapa e as cores de estado (verde ao vivo, âmbar alerta, vermelho falha) não mudam com o tema. No celular, o crédito fica resumido em "IRONLab · IronHide".
- **Voltar ao padrão IRONLab** a qualquer momento. Cada mudança fica na auditoria ("Cores do mapa alteradas").
- No servidor, só o técnico da equipe altera as cores; o banco recusa qualquer valor fora do formato `#RRGGBB` com as cinco cores.

## 0.38.0 — dezembro de 2026

### Portas (nova área, tecla `2`)
- **Conflitos encontrados automaticamente:** nome FTC repetido, endereço de hub repetido, componente sem hub ou em porta inexistente. Aparecem em vermelho no cartão do componente, na porta do hub e com um contador na área Portas.
- **Alertas e boas práticas:** componente sem nome FTC, motores de tração divididos entre hubs, tração no Expansion Hub com o Control Hub livre, muitos servos num hub e nomes com espaços, acentos ou símbolos. Cada item tem **Ver no mapa**.
- **Mapa de portas** de cada hub (motores M0–M3 e servos S0–S5), com **Adicionar** nas portas livres.
- **Sugestões de porta** para o próximo motor de tração, motor e servo, com o motivo da escolha.
- **Boas práticas de ligação:** nomes únicos, tração no mesmo hub, etiquetas nos cabos, encoders, endereços de hub, modo do servo, energia.
- Ao cadastrar ou editar um componente, os avisos aparecem **antes de salvar**.

### Notas flutuantes no mapa
- Botão **Nota** na barra do mapa: um lembrete com texto, cor, componente ou hub de referência e data.
- A nota é salva com o robô e **sincronizada com a equipe** como qualquer peça do mapa (mover, editar, desfazer).
- Notas atrasadas ou para hoje ganham destaque no mapa; o cartão do componente mostra quantas notas abertas ele tem.
- Aviso de lembretes vencidos uma vez por dia, lista de lembretes na área Portas e notas na busca (Ctrl K).

### Navegação
- Trilho em grupos e **atalhos fixos por área**: `1` Mapa, `2` Portas, `3` Telemetria, `4` Sessões, `5` Manutenção, `9` Relatório e `0` Instalação (`6` a `8` ficam para as próximas áreas).
- No celular, a barra inferior mostra as áreas principais e o botão **Mais** com as demais, Projetos, Ajuda e Ajustes.
- Em telas baixas, a lista de áreas do trilho rola e os botões de baixo ficam fixos.

## 0.37.1 — dezembro de 2026

### Download e celular
- **Página de download** em `https://ironlab-sand.vercel.app/baixar`:
  - botão para o instalador do Windows (sempre a versão mais recente);
  - passo a passo para instalar no Android e no iPhone;
  - QR code para abrir a página no celular.
- **Link fixo do instalador:** cada release publicada passa a ter também o arquivo `IRONLab-Windows-instalador.exe`. Assim, `releases/latest/download/IRONLab-Windows-instalador.exe` leva sempre à última versão.
- **IRONLab instalável no celular:** manifesto e ícones para "Instalar app" (Android) e "Adicionar à Tela de Início" (iPhone). Abre em tela cheia, como um app.
- Link "Baixar para Windows ou celular" na tela de login do site e na Ajuda.

## 0.37.0 — dezembro de 2026

### Relatório da temporada (equipes)
- **Nova área Relatório** (tecla `5`): resumo, ficha do robô (hubs, motores e servos com portas e modelos), sessões de telemetria (duração, pico de RPM, bateria, alertas e uso de cada motor), manutenção (ocorrências e intervenções do período) e equipe (membros, papéis e vagas).
- Período: temporada FTC atual (setembro a agosto), últimos 30 ou 90 dias, todo o histórico ou datas livres. Cada seção pode ser ligada ou desligada.
- **Gerar PDF** pela janela de impressão do sistema, no site e no desktop. A folha tem a identidade fixa do IRONLab e da equipe IronHide no cabeçalho e no rodapé.
- Tabelas de sessões, manutenção e componentes em **CSV** para o Excel.

### Relatório da Administração geral
- Nova aba **Relatório** no painel da Administração: equipes que entraram, todas as equipes com vagas, robôs e acessos no período, pedidos de adesão e de vagas, e auditoria do período. Também gera PDF e CSV.
- Função de banco `iron_admin_report` (migração `20261203001200`). Não traz e-mails, telefones nem IPs, e cada geração fica registrada na auditoria.

### Ponte do robô 1.0.1
- Depois de `IronLab.desligar()`, a ponte não responde mais nenhum pedido, nem um que chegue no mesmo instante.

### Interface
- A área Instalação passou para a tecla `6`.

## 0.36.0 — dezembro de 2026

### Ponte do robô e área Instalação
- **Ponte de telemetria pronta para o Control Hub** ([`robot/`](robot/README.md)): `IronLab.java` envia motores, servos e bateria ao IRONLab. Somente leitura, Java puro, funciona igual no Android Studio e no OnBotJava. Se algo falhar, o OpMode continua normalmente.
- **Blocos do IRONLab** (`IronLabBlocks.java`): `iniciar`, `atualizar` e `parar` no editor de Blocos.
- **Nova área Instalação** (tecla `5`): passo a passo para Android Studio (FTC SDK), OnBotJava e Blocos, com botões para copiar e baixar cada arquivo, conexão, modo leve e soluções para problemas comuns.
- **Teste automático da ponte no CI:** compila contra o FTC SDK oficial 12.0.0 e testa com um robô falso, passando a resposta pelo mesmo leitor do app.

### Interface
- No celular, a barra inferior se ajusta para caber todas as áreas.

## 0.35.1 — dezembro de 2026

Correções encontradas no primeiro uso real da produção.

- **Aprovar pedido de adesão** falhava com "Sem permissão para aprovar equipes" mesmo para a Administração geral: a função do servidor lia tabelas fechadas. Agora confere o papel e o pedido pela função de banco `iron_svc_check_approve` (migração `20261203001000`).
- **Auditoria sem repetições:** consultas da Administração (abrir uma equipe, listar pedidos) iguais à anterior só são registradas de novo depois de 30 minutos. Ações que mudam dados continuam sempre registradas (migração `20261203001100`).
- **Mensagens de conexão:** quando o servidor demora mais de 10 segundos, o app diz que o servidor demorou para responder, em vez de "Sem conexão".
- **Modelos de e-mail em português** para convite e redefinição de senha: [docs/equipes/modelos-de-email.md](docs/equipes/modelos-de-email.md).

## 0.35.0 — dezembro de 2026

Versão de testes ligada à **produção**: servidor Supabase de produção, termos 1.0 em vigor, app web publicado e instalador Windows apontando para o mesmo servidor.

### Produção
- Banco de produção com todas as migrações, **Termos 1.0** vigentes desde 3/12/2026 (conferidos por SHA-256), funções do servidor publicadas e limpeza diária agendada.
- App web em **https://ironlab-sand.vercel.app**, publicado a cada atualização do `main`, com CSP, HSTS e bloqueio de iframe.
- Instalador Windows compilado com o endereço da produção; ao publicar uma release no GitHub, o workflow anexa os instaladores a ela.

### Pedido de adesão
- A verificação anti-robô saiu da etapa Termos e foi para a **Revisão**, ao lado do botão **Enviar pedido**, que só libera depois da verificação; se um envio falhar, ela recomeça sozinha.
- Quando o servidor está sem a chave do Cloudflare, a mensagem diz que falta configuração (em vez de culpar quem preencheu) e o motivo fica nos registros da função.
- Link direto para o formulário: `https://ironlab-sand.vercel.app/?solicitar`.

### Desktop
- **Solicitar acesso para minha equipe** abre o formulário no navegador padrão: a verificação anti-robô só vale no domínio do site. A janela do app continua sem exibir nenhuma página externa.
- Convites e redefinições de senha disparados pelo desktop levam o link de volta para o site.

### Servidor
- `IP_HASH_SALT` passa a ser opcional (sem ele, o sal é a chave de serviço do projeto); `TURNSTILE_SECRET` continua obrigatório.

## 0.34.0 — dezembro de 2026

Blindagem do aplicativo desktop e do build. A proteção dos dados continua no servidor (o app não guarda segredos); estas camadas reduzem o que um código injetado ou um instalador adulterado conseguiriam fazer.

### Desktop (Tauri)
- **Nenhuma API nativa liberada para a página**: a interface não lê arquivos nem executa programas, mesmo que alguém injete código nela.
- **Política de conteúdo (CSP) estrita**: só roda o código do app e o captcha; conexões apenas com o Supabase (HTTPS/WSS) e o hub.
- **Navegação bloqueada**: a janela só exibe o próprio app (teste em Rust).
- Binário de distribuição **sem símbolos**, com LTO; ícone PNG para Linux/macOS; `Cargo.lock` versionado.

### Aplicativo
- O endereço do hub precisa ser da **rede local**; endereços da internet são recusados nas Configurações e na conexão.

### Engenharia
- `scripts/check-dist.mjs`: o build falha se tiver chave secreta do Supabase, mapa de código-fonte ou o atalho de login de desenvolvimento.
- Novo job de CI para o app desktop (`cargo test`).
- `docs/seguranca.md`: modelo de segurança e o que falta fazer antes de distribuir (assinatura do instalador, atualização assinada).

## 0.33.0 — dezembro de 2026

A equipe passa a editar o **mesmo robô ao mesmo tempo**, com as mudanças dos colegas aparecendo em tempo real e sem conflitos.

### Robôs da equipe
- **Enviar para a equipe** (em Projetos): o robô aberto passa a ser da equipe e fica guardado também no servidor; qualquer membro ativo o abre pela nova lista **Robôs da equipe**, em qualquer dispositivo.
- **Tempo real**: mover um hub, renomear, cadastrar componentes ou registrar manutenção aparece para os colegas em menos de um segundo.
- **Sem conflitos**: o robô é dividido em peças (cada hub, componente, cabo, atuador e registro) e as mudanças viajam como diferenças por campo. Edições de pessoas diferentes em peças ou campos diferentes se combinam; no mesmo campo vale a última aceita pelo servidor; uma exclusão vence edições simultâneas da mesma peça.
- **Offline**: sem internet, as edições ficam no dispositivo ("Offline · N") e são enviadas ao reconectar, por cima do que os colegas fizeram enquanto isso.
- **Quem está no robô**: as iniciais dos colegas com o mesmo robô aberto aparecem ao lado do nome do robô.
- O **desfazer** continua funcionando e não apaga o trabalho dos colegas.
- O técnico pode **arquivar** um robô da equipe; quem estiver com ele aberto pode mantê-lo só no próprio dispositivo.

### Segurança
- Robôs guardados em tabelas fechadas; leitura e escrita só por funções do servidor que conferem equipe, papel e termos; limite de 50 robôs por equipe e 2 MB por robô.
- Canal de tempo real **privado** por robô: o servidor só deixa entrar membros ativos da equipe dona; ninguém consegue publicar mudanças falsas no canal (as mudanças são transmitidas pelo próprio banco, com o autor real).
- Cliente de tempo real próprio, sem dependências novas.

### Engenharia
- Motor de sincronização com "sombra" (differential sync) e merge patch JSON (RFC 7386), com testes de convergência, offline, reabertura e respostas fora de ordem.
- Testes de integração no CI com o Supabase local: 20 gravações simultâneas sem perder nada e o canal privado do Realtime (membro recebe, outra equipe é barrada).
- Política de Privacidade atualizada (minuta): robôs da equipe no servidor e presença não armazenada.

## 0.32.0 — dezembro de 2026

O IRONLab passa a ser organizado por **equipes**, com um banco de dados fechado ao aplicativo e documentação legal de adesão.

### Equipes e papéis
- Três papéis: **Administração geral** (vê e gerencia todas as equipes), **técnico** (um por equipe, o adulto responsável) e **estudante** (até o número de vagas definido para cada equipe).
- **Pedido de adesão público** ("Solicitar acesso para minha equipe"): formulário em cinco etapas com rascunho salvo, captcha (Cloudflare Turnstile) e limite de envios; a resposta não revela se um e-mail já existe.
- **Painel da Administração geral**: fila de pedidos de adesão e de vagas, aprovação com número de vagas (o técnico recebe o convite por e-mail), equipes (vagas, suspensão, transferência, troca de técnico), contas sem equipe, auditoria e publicação de termos.
- **Minha equipe**: o técnico convida, suspende e exclui estudantes, com contador de vagas, vê quem está com convite pendente, reenvia convites e pede mais vagas; o estudante consulta (sem ver e-mails).
- Convites não aceitos em 7 dias expiram e liberam a vaga.

### Termos e LGPD
- Termos de Uso, Política de Privacidade e Termo de Responsabilidade do Técnico em `docs/termos/` (minuta para revisão jurídica), com fundamentação legal.
- Termos **versionados** no banco com hash SHA-256; aceite registrado por pessoa e versão; uma nova versão exige novo aceite antes de usar o app.
- Registros de acesso guardados por 6 meses (Marco Civil, art. 15) e limpeza automática diária; pedidos recusados apagados após 12 meses.

### Segurança
- **Banco fechado**: nenhuma tabela é acessível com a chave pública; tudo passa por funções do servidor que conferem conta, equipe, papel e termos.
- Vagas garantidas no banco com a equipe travada durante o convite (teste automático de corrida com 5 convites simultâneos).
- Edge Functions reescritas: regras conferidas no banco **antes** de enviar o e-mail; um convite nunca apaga uma conta existente (só o usuário criado na própria chamada é desfeito).
- Funções do banco fechadas por padrão (teste de invariante cobre todas as funções e tabelas); leituras da Administração auditadas; provas de aceite e registros de acesso sobrevivem à exclusão da conta.
- Cadastro aberto desligado: contas só por convite.

### Aplicativo
- Robôs, projeto aberto e sessões de teste **separados por conta** no dispositivo; dados anteriores vão para a primeira conta que entrar.
- Acesso offline bloqueado com equipe suspensa ou termos pendentes.

### Engenharia
- Supabase local com migrações versionadas (a primeira reproduz a produção), 9 suítes pgTAP e job de banco no CI.
- Testes do formulário de adesão, cliente RPC, cache offline e armazenamento por conta (Vitest).
- Removidos `schema.sql`, `grants.sql`, os papéis antigos (proprietário, administrador, mentor, integrante, leitor) e as tabelas da nuvem experimental, que estavam vazias e serão redesenhadas no projeto de edição em tempo real.

## 0.31.0 — dezembro de 2026

Redesenho completo da interface e reorganização do código, preservando a essência: mapa sobre as fotos reais dos hubs REV, identidade preto/grafite/verde e as mesmas regras de telemetria.

### Interface
- Nova estrutura de aplicativo: barra superior compacta, navegação lateral (Mapa, Telemetria, Sessões, Manutenção), ficha lateral encaixada e barra de status.
- Design system próprio: tokens de cor, tipografia Archivo embarcada (funciona sem internet), componentes consistentes; fim das ~2.400 linhas de CSS com sobreposições `!important`.
- Mapa ao vivo: cabos animados quando há telemetria, RPM, potência e posição direto nos cartões, portas do hub coloridas pelo estado.
- Paleta de comandos (`Ctrl K`), atalhos de teclado, toasts com **Desfazer**, confirmações acessíveis no lugar de `window.confirm`.
- Tela de login com a identidade da marca; tema de alto contraste completo e persistente; layout para celular.
- Favicon e título próprios (antes eram os do template Vite).

### Novidades
- **Simulador de telemetria**: treina a equipe e demonstra o app sem o robô, com bateria descarregando e travamento simulado.
- **Visão Telemetria**: bateria com histórico, enlace, alertas, blocos por motor com gráfico, servos ao vivo, comparação rápida e leituras que chegam do robô mas não estão no mapa.
- **Visão Manutenção**: ocorrências e intervenções de todos os atuadores, com filtros e busca.
- **Ficha do hub**: renomear, ver portas ocupadas, adicionar componentes, remover Expansion Hub.
- Registros de manutenção com **autor** e responsável pela conclusão.
- Desfazer/refazer no mapa e **organização automática** do layout.
- Telemetria de servos na ficha (antes recebida, mas nunca exibida).
- **Regras de diagnóstico** ajustáveis (antes fixas no código).
- Sessões no IndexedDB (até 50 sessões; o localStorage enchia com 4), migração automática das antigas.
- Registro de conexão com transições de estado e alertas, exportável.

### Funcionalidades que estavam documentadas e faltavam
- Edge Function **`delete-member`** e ação **Excluir** com confirmação digitando o nome (descritas em `docs/user-management.md`, mas ausentes).
- Tela para **definir a senha** ao abrir links de convite e de recuperação (antes o link caía no app e era ignorado).
- **Acesso offline** por até 7 dias no Wi-Fi do robô.
- Renovação automática do token com o app aberto.
- **Minha conta** para todas as funções (antes só administradores conseguiam trocar a senha).

### Correções
- "Novo robô" apagava o projeto atual; agora ele fica na biblioteca. "Salvar como" também podia perder o original.
- O indicador mostrava "Alterações locais" para sempre após qualquer edição.
- Servos novos eram posicionados uns sobre os outros; Expansion Hubs manuais sobrepunham o Control Hub.
- Backspace com o Control Hub selecionado o apagava sem volta.
- Importação podia associar duas peças à mesma identidade (e ao mesmo histórico).
- Ping fazia uma segunda requisição ao hub a cada 5 s; agora mede a própria leitura.
- Tema de alto contraste não era reaplicado ao abrir o app.
- `index.html` apontava para um ícone inexistente; configuração do lint não era lida (`_oxlintrc.json`).
- Lockfile fora de sincronia com o `package.json` (quebrava `npm ci`).

### Engenharia
- `App.tsx` de 2.393 linhas dividido em hooks (`useProject`, `useTelemetry`, `useSessions`, `usePreferences`) e componentes por área.
- 39 testes unitários (Vitest) para parser FTC, diagnóstico, sessões, telemetria, simulador, layout, biblioteca e autenticação.
- Lint sem avisos; CI no GitHub Actions com lint, testes e build; build desktop usa `npm ci`.
- Versão única a partir do `package.json`; bibliotecas separadas em chunks.
- Removidos código morto (`DiagnosticPanel`) e sobras do template.

## Versões anteriores

- [0.29.0 — cabeçalho](docs/releases/v0.29.0-cabecalho.md)
- [0.28.5 — interface](docs/releases/v0.28.5-interface.md)
- [0.28.3 — identidade visual](docs/releases/v0.28.3-identidade-visual.md)
- [0.27.1 — perfil de motor](docs/releases/v0.27.1-perfil-de-motor.md)
- [0.27 — preparação desktop](docs/releases/v0.27-pre-desktop.md)
- [0.25.6 — telemetria](docs/releases/v0.25.6-telemetria.md)
