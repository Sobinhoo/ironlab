# Roteiro da bateria de testes — IRONLab 0.41

Teste no **site** (`https://ironlab-sand.vercel.app`) e no **app desktop** (instalador `.exe` da versão 0.41.0: na [página de releases](https://github.com/Sobinhoo/ironlab/releases) ou o arquivo repassado pela administração). Os dois usam o mesmo servidor de produção: o que for criado nos testes fica de verdade no banco. No fim, recuse os pedidos de teste e exclua as contas de teste.

Marque cada item com ✅ (passou), ❌ (falhou) ou ⏭️ (pulado). Para cada ❌, preencha um [relato de problema](#relato-de-problema).

## Antes de começar

Itens de painel, feitos por quem administra:

- [ ] Cloudflare → **Turnstile** → widget do IRONLab: **Hostnames** inclui `ironlab-sand.vercel.app`.
- [ ] Supabase → **Edge Functions → Secrets**: `TURNSTILE_SECRET` é a **Secret Key** do mesmo widget cuja **Site Key** está na Vercel (`VITE_TURNSTILE_SITE_KEY`). Depois de trocar a Site Key, o site precisa ser republicado. Passo a passo em [Configurar o Cloudflare Turnstile](../equipes/configurar-cloudflare-turnstile.md).
- [ ] Supabase → **Authentication → URL Configuration**:
  - **Site URL** = `https://ironlab-sand.vercel.app`;
  - **Redirect URLs** inclui `https://ironlab-sand.vercel.app/**`.
- [ ] Supabase → **Authentication → SMTP Settings**: SMTP próprio configurado (o mesmo do Brevo usado na homologação serve). Sem ele, o Supabase só entrega e-mails para os membros do projeto, e convites para estudantes **não chegam**.
- [ ] Supabase → **Authentication → Sign In / Providers → Email**: "Allow new users to sign up" **desligado**.
- [ ] Vercel → **Settings → Deployment Protection**: o site abre numa janela anônima sem pedir login da Vercel.
- [ ] Supabase → **Authentication → Multi-Factor**: **TOTP (App Authenticator)** habilitado. Necessário para os itens S1 a S6.

E-mails de teste: um endereço do Gmail vira vários. `seuemail+tecnico@gmail.com`, `seuemail+aluno1@gmail.com` e `seuemail+aluno2@gmail.com` são contas **diferentes** para o IRONLab, e todos os e-mails chegam na mesma caixa.

| Papel no teste | E-mail sugerido |
|---|---|
| Administração geral | sua conta atual de administrador |
| Técnico | `seuemail+tecnico@gmail.com` |
| Estudante 1 | `seuemail+aluno1@gmail.com` |
| Estudante 2 | `seuemail+aluno2@gmail.com` |

Use **dois computadores**, ou o site e o desktop lado a lado, para os testes de tempo real.

## A. Instalação e abertura

| # | Passos | Resultado esperado | ✅/❌ |
|---|---|---|---|
| A1 | Abra o site numa janela anônima. | Tela de login com "MCI Lab · versão 0.41.0". | |
| A2 | Baixe o `.exe` e instale. Se o Windows avisar, use **Mais informações → Executar assim mesmo**. | Instala sem erro e cria o atalho **IRONLab**. | |
| A3 | Abra o app desktop. | Mesma tela de login, versão 0.41.0. | |
| A4 | No celular, abra `https://ironlab-sand.vercel.app/baixar` (ou leia o QR code da página no computador). Siga as instruções do seu aparelho. | O ícone do IRONLab aparece na tela inicial e abre em tela cheia, na tela de login. | |
| A5 | No computador, `https://ironlab-sand.vercel.app/baixar` → **Baixar para Windows**. | Baixa `IRONLab-Windows-instalador.exe` da versão mais recente. | |

## B. Pedido de adesão (como futuro técnico)

| # | Passos | Resultado esperado | ✅/❌ |
|---|---|---|---|
| B1 | No site, clique em **Solicitar acesso para minha equipe**. | Formulário em 5 etapas. | |
| B2 | Tente avançar com campos vazios. | Mensagens de erro em cada campo obrigatório; não avança. | |
| B3 | Preencha a etapa 1, recarregue a página e volte ao formulário. | Os dados continuam lá (rascunho salvo). | |
| B4 | Na etapa **Termos**, tente marcar um aceite antes de abrir o documento. | A caixa só libera depois de abrir o documento. | |
| B5 | Chegue à **Revisão**. | O quadro da Cloudflare aparece, **sem** o aviso "Somente para teste", e o botão **Enviar pedido** fica bloqueado até a verificação terminar. | |
| B6 | Envie, usando o e-mail do **técnico**. | "Pedido recebido". | |
| B7 | No **desktop**, clique em **Solicitar acesso para minha equipe**. | O formulário abre no **navegador padrão**, e o app mostra um aviso com o endereço. | |
| B8 | Abra `https://ironlab-sand.vercel.app/?solicitar`. | Abre direto no formulário. | |

## C. Administração geral

| # | Passos | Resultado esperado | ✅/❌ |
|---|---|---|---|
| C1 | Entre com a conta de administrador → **menu da conta → Administração**. | Aba **Pedidos** com o pedido do item B6 e um contador. | |
| C2 | Envie outro pedido de teste (outro número FTC) e **recuse-o** com um motivo. | Sai da fila; aparece na **Auditoria**. Nenhum e-mail é enviado. | |
| C3 | **Aprove** o pedido do B6 com **2 vagas**. | Equipe criada; o técnico recebe o e-mail de convite. | |
| C4 | Aba **Equipes**: abra a equipe criada. | Mostra 2 vagas, o técnico com "convite pendente". | |

## D. Técnico

| # | Passos | Resultado esperado | ✅/❌ |
|---|---|---|---|
| D1 | Abra o e-mail de convite do técnico e clique no link. | Abre o **site** na tela de criar senha. | |
| D2 | Crie a senha (mínimo 8 caracteres). | Pede o aceite dos 3 termos; depois entra no app. | |
| D3 | **Minha equipe** → convide o Estudante 1 e o Estudante 2. | "Convite enviado"; vagas 2 de 2; os dois com "convite pendente". | |
| D4 | Tente convidar um terceiro estudante. | Recusado: sem vagas. | |
| D5 | **Reenviar convite** de um estudante. | "Convite reenviado"; chega novo e-mail. | |
| D6 | **Pedir mais vagas** (ex.: 3). | "Pedido de vagas enviado"; aparece para a Administração, que aprova. | |
| D7 | Entre no desktop com a conta do técnico. | Entra normalmente; mesma equipe. | |

## E. Estudante

| # | Passos | Resultado esperado | ✅/❌ |
|---|---|---|---|
| E1 | Estudante 1: link do convite → senha → termos. | Entra como estudante. | |
| E2 | Abra **Minha equipe**. | Vê os nomes, **sem** e-mails, e sem botões de gestão. | |
| E3 | Técnico: **Suspender** o Estudante 1. Estudante 1: saia e entre de novo. | Acesso bloqueado com aviso de suspensão. | |
| E4 | Técnico: **Reativar**. | O estudante volta a entrar. | |
| E5 | Técnico: **Excluir permanentemente** o Estudante 2. | "Estudante excluído"; a vaga é liberada. | |

## F. Robô da equipe em tempo real

| # | Passos | Resultado esperado | ✅/❌ |
|---|---|---|---|
| F1 | Técnico: crie um robô (mapa elétrico com hubs e componentes) → **Projetos e robôs → Enviar para a equipe**. | O robô passa a ser da equipe. | |
| F2 | Estudante (outro computador): **Robôs da equipe** → abra o robô. | Mesmo robô; as iniciais do colega aparecem ao lado do nome. | |
| F3 | Os dois editam ao mesmo tempo **peças diferentes** (um move um hub, o outro renomeia um componente). | As duas mudanças aparecem nos dois lados em cerca de 1 segundo, sem perder nada. | |
| F4 | Os dois editam **o mesmo campo** quase juntos. | Fica o último valor aceito; ninguém trava. | |
| F5 | Um deles desliga o Wi-Fi, edita, vê "Offline · N" e religa. | As edições são enviadas e aparecem para o outro. | |
| F6 | Use **desfazer** depois de uma edição do colega. | Desfaz só a sua edição. | |
| F7 | Técnico: **Arquivar** o robô. | Some da lista **Robôs da equipe**. | |

## G. Robô, telemetria e manutenção

| # | Passos | Resultado esperado | ✅/❌ |
|---|---|---|---|
| G1 | **Preferências → Endereço IP**: digite um endereço da internet (ex.: `8.8.8.8`). | Recusado ("Use um endereço da rede local"). | |
| G2 | Conecte o computador ao Wi-Fi do Control Hub e use `192.168.43.1`. Sem robô, escolha o **simulador** em "Fonte da telemetria". | RPM, potência e bateria ao vivo. | |
| G3 | **Sessões**: grave uma sessão curta. | A sessão fica salva e pode ser reaberta. | |
| G4 | **Manutenção**: registre uma ocorrência e uma intervenção num atuador. | O registro aparece no histórico do atuador. | |
| G5 | Já logado, fique sem internet e reabra o app. | Funciona offline (até 7 dias após o último login validado). | |

## P. Portas e notas do mapa

Use um robô com pelo menos dois motores. No fim, desfaça as mudanças de teste (Ctrl Z) ou exclua as notas.

| # | Passos | Resultado esperado | ✅/❌ |
|---|---|---|---|
| P1 | Abra a área **Portas** (tecla `2`). | Resumo de portas ocupadas, conflitos e lembretes; alertas; mapa de portas de cada hub; sugestões; boas práticas. | |
| P2 | No mapa, dê o mesmo **nome FTC** a dois motores (ex.: `frontLeft`). | Selo vermelho nos dois cartões e nas portas do hub. Em **Portas**: "Nome FTC repetido" com **Ver no mapa**. O trilho mostra um contador vermelho em Portas. | |
| P3 | Cadastre um motor numa porta livre e digite um nome FTC já usado; depois `front left`. | Antes de salvar: aviso vermelho de nome repetido e, para `front left`, a dica de evitar espaços. | |
| P4 | **Portas → Sugestões de porta → Usar** no "Próximo motor de tração". | Abre o cadastro no mapa, na porta sugerida. | |
| P5 | No mapa, botão **Nota** na barra. Escreva um texto, escolha uma cor, prenda a um motor ("Sobre") e coloque a data de hoje. | A nota aparece no mapa com a cor, o componente e "Vence hoje". O cartão do motor mostra o selo de nota. | |
| P6 | Recarregue o app (F5 no site). | Aparece uma vez o aviso "Há um lembrete para você" com **Ver lembretes**. Recarregar de novo no mesmo dia não repete o aviso. | |
| P7 | **Portas → Lembretes**: marque a nota como concluída. | A nota fica apagada e riscada no mapa e sai dos lembretes abertos. | |
| P8 | Selecione a nota e aperte **Delete**. | "Nota excluída" com **Desfazer**; desfazendo, a nota volta. | |
| P9 | Robô da equipe aberto em dois computadores: um cria e move uma nota. | A nota aparece e se move no outro computador em cerca de 1 segundo. | |
| P10 | No celular (ou janela estreita), veja a barra inferior. | Mapa, Portas, Telemetria, Manutenção e **Mais**. **Mais** abre Sessões, Relatório, Instalação, Projetos, Ajuda e Ajustes. | |

## M. Cores do mapa da equipe

No fim, volte ao padrão (M6).

| # | Passos | Resultado esperado | ✅/❌ |
|---|---|---|---|
| M1 | Técnico: **Minha equipe → Cores do mapa** → paleta **Azul-marinho** → **Salvar cores**. | A prévia muda antes de salvar. Depois: "Cores do mapa salvas" e o mapa fica azul na hora. | |
| M2 | Veja o canto inferior do mapa. | O crédito "**IRONLab** · um projeto da **IronHide** · FTC 26956 · cores da equipe …" continua com as cores originais (verde e branco). | |
| M3 | Mude **Destaque da equipe** para um vermelho (ex.: `#f25a5f`). | Aviso "parecido com o vermelho de conflitos e falhas"; **Salvar cores** fica desabilitado. Clique em **Descartar**. | |
| M4 | Estudante: recarregue o app e abra **Minha equipe**. | O mapa usa as cores da equipe. Em Cores do mapa: só a prévia e "Só o técnico altera as cores do mapa". | |
| M5 | Outra equipe ou a Administração geral: abra o mapa. | Cores padrão do IRONLab (o tema é só da equipe que escolheu). | |
| M6 | Técnico: **Voltar ao padrão IRONLab**. | O mapa volta ao verde padrão. Na **Administração → Auditoria** aparecem os registros "Cores do mapa alteradas". | |
| M7 | No celular, abra o mapa. | O crédito aparece resumido: "IRONLab · IronHide". | |

## R. Ponte no robô de verdade

Precisa do Control Hub. Siga a área **Instalação** (tecla `0`) no app.

| # | Passos | Resultado esperado | ✅/❌ |
|---|---|---|---|
| R1 | **Instalação**: troque entre Android Studio, OnBotJava e Blocos. Use **Copiar código** e **Baixar** num arquivo. | Cada aba mostra seus passos; o código copiado e o arquivo baixado são iguais. | |
| R2 | Pelo **OnBotJava**, envie `IronLab.java` e `IronLabExemplo.java` e clique em **Build Everything**. | Compila sem erro. | |
| R3 | No Driver Station, rode **IRONLab - Exemplo** só até o INIT. No desktop, **Conectar** em `192.168.43.1:8765`. | "Aguardando OpMode". | |
| R4 | Aperte ▶ no Driver Station e gire um motor com a mão. | "Conectado"; RPM, ticks e bateria mudam no cartão do motor (o nome no mapa precisa ser igual ao da configuração). | |
| R5 | Pare o OpMode. | Em até 3 segundos, volta a "Aguardando OpMode". Os valores somem da tela. | |
| R6 | Envie também `IronLabBlocks.java`, faça o Build e recarregue os Blocos. Monte iniciar / atualizar / parar num OpMode de Blocos. | Os blocos aparecem em **Java Classes → IronLabBlocks** e a telemetria funciona como no R4. | |
| R7 | Faça um Build no OnBotJava de novo e rode o OpMode outra vez. | Conecta normalmente (sem erro de porta em uso). | |

## Rel. Relatórios

| # | Passos | Resultado esperado | ✅/❌ |
|---|---|---|---|
| Rel1 | Técnico, no computador onde a equipe grava os testes: **Relatório** (tecla `9`), período "Temporada". | A prévia mostra o resumo, a ficha do robô, as sessões, a manutenção e a equipe (nomes e papéis). | |
| Rel2 | Desmarque **Equipe** e **Manutenção**. | As duas seções somem da prévia. | |
| Rel3 | **Gerar PDF** → na janela de impressão, **Salvar como PDF**. Faça no site e no desktop. | PDF em A4, com cabeçalho escuro e logo do IRONLab, "Um projeto da equipe IronHide · FTC 26956" e rodapé da IronHide. Sem a interface do app. | |
| Rel4 | Baixe os três CSV e abra no Excel. | Acentos corretos e uma coluna por campo. | |
| Rel5 | Escolha datas com a final antes da inicial. | Aviso para conferir as datas; sem relatório. | |
| Rel6 | Administração → aba **Relatório** → **Gerar relatório** (temporada). | Equipes, pedidos e auditoria do período. Sem e-mails, telefones ou IPs. | |
| Rel7 | **Gerar PDF** e os três CSV na Administração. | Mesmo padrão do Rel3/Rel4. | |
| Rel8 | Aba **Auditoria**. | Aparece "Relatório da administração gerado". | |

## H. Conta e segurança

| # | Passos | Resultado esperado | ✅/❌ |
|---|---|---|---|
| H1 | Login → **Esqueci minha senha** com o e-mail do técnico. | Chega o e-mail; o link abre o **site** para criar nova senha. | |
| H2 | **Menu da conta → Minha conta → Conta → Alterar senha**. | "Senha alterada"; a nova senha funciona. | |
| H3 | Administração: **Suspender equipe**. Técnico e estudante reconectam. | Ambos bloqueados com o aviso de equipe suspensa. | |
| H4 | Administração: **Reativar equipe**. | O acesso volta. | |
| H5 | Envie 4 pedidos de adesão seguidos com o mesmo e-mail. | A tela sempre diz "Pedido recebido", mas a fila mostra no máximo 3 (limite por e-mail, sem revelar). | |

## S. Verificação em duas etapas e aparelhos

Precisa de um aplicativo autenticador no celular (Google Authenticator, Microsoft Authenticator, 2FAS, Authy…). Para os itens de aparelhos, use até quatro lugares diferentes: o site, o desktop, o celular e uma janela anônima contam como aparelhos distintos.

| # | Passos | Resultado esperado | ✅/❌ |
|---|---|---|---|
| S1 | Entre como **técnico** e abra o menu da conta. | Bolinha âmbar no avatar e o item **Ativar verificação em duas etapas**. Para estudantes, o lembrete não aparece. | |
| S2 | **Minha conta → Segurança → Ativar verificação em duas etapas**. Leia o QR code no aplicativo autenticador e digite o código. | "Verificação em duas etapas ativada"; o selo muda para "Ativada"; a bolinha some do avatar. Um código errado mostra "Código incorreto ou vencido". | |
| S3 | Saia e entre de novo com e-mail e senha. | Pede o código de 6 dígitos; com o código certo, entra. | |
| S4 | No outro computador (ou no desktop), entre com a mesma conta. | Também pede o código. | |
| S5 | **Minha conta → Acessos**. | Lista os acessos com aparelho e rede (IP), e o evento "Verificação em duas etapas ativada". | |
| S6 | **Minha conta → Segurança → Desativar** (confirme). Saia e entre de novo. | Entra só com a senha. Deixe ativada de novo no fim se quiser. | |
| S7 | Administração → **Segurança**: abra a equipe de teste e mude **Aparelhos por conta** para **2** → Salvar limite. | "Limite de aparelhos da equipe atualizado"; a tabela mostra 2 com a marca "próprio". | |
| S8 | Entre com o **estudante** no site e no desktop; depois, tente entrar num terceiro lugar (celular ou janela anônima). | O terceiro mostra **Limite de aparelhos** com a lista dos outros dois. | |
| S9 | Nessa tela, clique em **Desconectar** num dos aparelhos. | O terceiro entra. No aparelho desconectado, em até 10 minutos (ou na próxima ação que salve algo), volta ao login com "Este aparelho foi desconectado". | |
| S10 | Estudante: **Minha conta → Segurança → Sair de todos os outros aparelhos**. | Só o aparelho atual continua conectado; os outros voltam ao login. | |
| S11 | Administração → **Segurança** → equipe de teste → **Desconectar** um aparelho do técnico. | O aparelho do técnico volta ao login; a **Auditoria** mostra "Aparelho desconectado". | |
| S12 | Com a verificação do técnico ativa, Administração → **Remover duas etapas** no técnico. | "Verificação em duas etapas removida"; o técnico entra só com a senha. | |
| S13 | Administração → Segurança → **Usar o padrão (3)** na equipe de teste. | A tabela volta a mostrar 3, sem "próprio". | |
| S14 | Menu da conta → **Sair** num aparelho e entre de novo nele. | Os outros aparelhos continuam conectados (Sair encerra só a sessão daquele aparelho). | |

Não ligue **Exigir aparelho registrado** durante os testes, a não ser que todos os apps para computador já estejam na 0.40 ou mais nova.

## T. Tarefas, diário e trilha

Use o técnico e os dois estudantes da equipe de teste, de preferência em dois aparelhos lado a lado. As telas se atualizam sozinhas a cada 30 segundos; o botão de atualizar, ao lado de "Atualizado há…", busca na hora.

| # | Passos | Resultado esperado | ✅/❌ |
|---|---|---|---|
| T1 | Estudante 1: tecla `6` (ou **Tarefas** no trilho; no celular, **Mais → Tarefas**). | Quadro vazio com **Criar a primeira tarefa**. | |
| T2 | **Nova tarefa**: título "Trocar a correia do braço", área Mecânica, prioridade Alta, responsável Estudante 2, prazo amanhã → **Criar tarefa**. | O cartão aparece em **A fazer** com "Alta", "Vence amanhã" e o nome do Estudante 2. | |
| T3 | Crie outra tarefa com prazo de dois dias atrás. | O cartão mostra "Atrasada há 2 dias", em vermelho, e o resumo conta 1 atrasada. | |
| T4 | Arraste a primeira tarefa para **Em andamento**; depois clique em **Concluir** no cartão. Recarregue a página. | Muda de coluna na hora e continua em **Concluídas** depois de recarregar. | |
| T5 | Estudante 2, no outro aparelho: Tarefas → **Comigo**. | Mostra só a tarefa em que ele é o responsável. | |
| T6 | Estudante 1 e técnico abrem a mesma tarefa aberta. O técnico muda o título e salva; depois o estudante muda o prazo e salva. | O estudante recebe o aviso de que outra pessoa alterou a tarefa. **Ver a versão atual** mostra o título do técnico; **Manter a minha** e salvar de novo grava a mudança do estudante. | |
| T7 | Estudante 2 abre uma tarefa criada pelo Estudante 1. Depois, o técnico abre a mesma tarefa. | Para o Estudante 2, sem o botão **Excluir**. O técnico vê **Excluir** e consegue excluir (pede confirmação). | |
| T8 | Estudante 1: tecla `7` → **Novo registro**: categoria Testes, duração 90 min, título, "O que foi feito e o que aprendemos", participantes Estudante 1 e Estudante 2 → **Salvar**. | Registro no mês atual com "A revisar", "1 h 30 min" e 2 participantes; o resumo soma as horas. | |
| T9 | Estudante 2 abre o registro do Estudante 1. | Pode ler, mas sem **Editar**, **Excluir** ou **Marcar como revisado**. | |
| T10 | Técnico: Diário → **A revisar** → abra o registro → **Marcar como revisado**. | O registro ganha "Revisado" e sai do filtro **A revisar**. | |
| T11 | Estudante 1 edita o registro revisado e salva. | Volta para "A revisar". | |
| T12 | Técnico: **PDF** e **CSV** no Diário. | O PDF tem o resumo (registros, horas, pessoas, revisados), os registros com "Revisado por …" e o crédito da IronHide. O CSV abre no Excel com acentos corretos. | |
| T13 | Estudante 1: tecla `8`. | "0 de 10" lições concluídas; a próxima lição é Control Hub e Expansion Hub, com o botão **Começar**. | |
| T14 | Abra **Control Hub e Expansion Hub** → **Fazer o quiz** → clique em **Corrigir** sem responder tudo. | Aviso "Responda todas as perguntas antes de corrigir." | |
| T15 | Responda todas, errando uma → **Corrigir**. | 75%, lição concluída, explicação em cada pergunta e **Próxima lição**. A lista mostra "1 de 10". | |
| T16 | Técnico: Trilha → **Progresso da equipe**. Depois, o Estudante 2 abre a Trilha. | O técnico vê 75 na lição 1 do Estudante 1 e "1/10". O Estudante 2 não tem a aba **Progresso da equipe**. | |
| T17 | Administração geral: teclas `6`, `7` e `8`. | Tarefas e Diário mostram "Área de cada equipe". A Trilha funciona e salva a nota da própria conta. | |
| T18 | Com o quadro de tarefas aberto, desligue a internet (ou conecte ao Wi-Fi do robô) e clique em atualizar. | Aviso "Sem conexão com o servidor" com a hora da cópia; as tarefas continuam visíveis e **Nova tarefa** fica desativado. Com a internet de volta, **Tentar de novo** atualiza. | |
| T19 | **Sair** e entrar com outra conta de outra equipe (ou a Administração). | Nada das tarefas, do diário ou da trilha da conta anterior aparece. | |
| T20 | Celular: **Mais → Tarefas**, **Diário** e **Trilha**. | Tarefas mostra uma coluna por vez, com o seletor de colunas; nenhuma tela rola para o lado. | |

## Limpeza no fim

1. Recuse os pedidos de teste que sobraram.
2. **Minha equipe**: exclua os estudantes de teste.
3. Administração → **Equipes**: suspenda a equipe de teste. Para apagar tudo, use o SQL Editor ou peça ajuda.
4. Se mudou o limite de aparelhos da equipe de teste, volte para **Usar o padrão**.
5. As tarefas, o diário e a trilha da equipe de teste somem junto com a equipe. Se a equipe for continuar, exclua as tarefas e os registros de teste.

## Relato de problema

Copie e preencha um bloco por problema:

```text
Item do roteiro: (ex.: F3)
Onde: site / desktop — navegador e Windows (versão)
Conta usada: (técnico / estudante / administração)
O que fiz:
O que esperava:
O que aconteceu (mensagem exata):
Horário aproximado: (para achar nos registros do servidor)
Print ou vídeo: (anexe)
```
