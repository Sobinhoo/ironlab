-- Gerado por scripts/build-terms-migration.mjs a partir de docs/termos/. Não edite à mão.
-- MINUTA: contém campos [PREENCHER]. Gere de novo sem --draft antes da produção.
begin;
update public.iron_terms_versions set active = false where kind = 'uso' and active;
insert into public.iron_terms_versions (kind, version, body_md, sha256, active)
values ('uso', '1.0-minuta', $iron_terms$# Termos de Uso do IRONLab

**Versão 1.0 · vigente a partir de [PREENCHER: data]** · minuta para revisão jurídica

---

### Resumo em linguagem simples

> - O IRONLab é um laboratório digital para equipes de robótica FTC.
> - Só entra quem tem o **pedido de adesão aprovado**.
> - Cada equipe tem **um técnico adulto** e um número limitado de **estudantes**.
> - **Cada pessoa tem a própria conta.** Não empreste a sua senha.
> - Use o IRONLab só para a sua equipe. **Não tente acessar outras equipes**, desmontar o app ou burlar a segurança. Isso pode até ser crime.
> - Os dados do robô são da **sua equipe**.
> - Se você descumprir as regras, a conta ou a equipe pode ser **suspensa**.
> - Quando estes termos mudarem, você será avisado e precisará aceitar de novo.
>
> Este resumo ajuda na leitura, mas o que vale é o texto completo abaixo.

---

## 1. Definições

Para estes Termos:

- **IRONLab:** o aplicativo (web e desktop), seus servidores e serviços, mantidos por [PREENCHER: nome ou razão social], inscrito no [PREENCHER: CPF/CNPJ], com contato em [PREENCHER: e-mail].
- **Administração:** as pessoas autorizadas pelo IRONLab a aprovar equipes, conceder vagas e suspender contas.
- **Equipe:** a equipe de robótica cujo pedido de adesão foi aprovado.
- **Técnico:** o adulto responsável pela equipe no IRONLab, que aceitou o Termo de Responsabilidade do Técnico.
- **Estudante:** o integrante da equipe convidado pelo técnico.
- **Vagas:** o número máximo de contas de estudante que a Administração concedeu à equipe.
- **Dados da equipe:** mapas do robô, registros de manutenção, sessões de teste, telemetria e demais informações que a equipe insere ou gera.
- **Usuário:** qualquer pessoa com conta no IRONLab.

## 2. Aceite e capacidade

2.1. O uso do IRONLab depende do aceite destes Termos e da ciência da **Política de Privacidade**. O técnico também aceita o **Termo de Responsabilidade do Técnico**.

2.2. O aceite é feito eletronicamente, marcando a caixa correspondente. O IRONLab registra a conta, a versão do documento e a data e hora. As partes reconhecem esse meio como válido para comprovar o aceite (MP 2.200-2/2001, art. 10, §2º; Código Civil, art. 107).

2.3. **Estudantes menores de 18 anos** só podem usar o IRONLab com a **autorização de um dos pais ou do responsável legal**. Ela normalmente é coletada pela **instituição de ensino** à qual a equipe pertence. O técnico confirma, antes do convite, que essa autorização existe e cobre o uso do IRONLab. Menores de 16 anos são **representados** e os de 16 e 17 anos são **assistidos** por seus responsáveis (Código Civil, arts. 3º, 4º, I, e 1.634, VII).

2.4. Quem não concordar com estes Termos não deve usar o IRONLab.

## 3. Adesão da equipe

3.1. O acesso é concedido **por equipe**, após o envio do Formulário de Adesão e a **aprovação** da Administração.

3.2. A Administração pode **recusar** um pedido, informando o motivo. A equipe pode enviar novo pedido.

3.3. Na aprovação, a Administração define o **número de vagas** de estudante da equipe. A equipe pode pedir mais vagas pelo aplicativo, e a decisão cabe à Administração.

3.4. Cada pessoa pertence a **uma única equipe**. Só a Administração pode transferir alguém de equipe.

## 4. Contas

4.1. As contas são **pessoais, individuais e intransferíveis**, vinculadas ao e-mail do usuário.

4.2. É proibido:
- compartilhar senha;
- usar a conta de outra pessoa;
- criar contas para contornar o limite de vagas;
- informar dados falsos.

4.3. O usuário é responsável pelo sigilo da senha e pelas ações feitas com a sua conta. Suspeitas de uso indevido devem ser comunicadas de imediato ao técnico ou a [PREENCHER: e-mail].

4.4. Quem deixar a equipe deve ter a conta suspensa ou removida pelo técnico, conforme o Termo de Responsabilidade do Técnico.

## 5. Uso permitido

5.1. O IRONLab deve ser usado **somente** para atividades da equipe de robótica do usuário: planejar, montar, testar, diagnosticar e manter o robô, e estudar sobre ele.

5.2. É vedado:

a) acessar, ou tentar acessar, dados de outras equipes ou funções para as quais o usuário não tem permissão;
b) usar robôs, scripts ou outros meios automatizados fora das funções oferecidas pelo aplicativo;
c) sobrecarregar, interromper ou prejudicar o serviço;
d) inserir conteúdo ilegal, ofensivo, discriminatório, que exponha terceiros ou que viole direitos alheios;
e) inserir dados pessoais de terceiros sem necessidade, como fotos de pessoas ou documentos;
f) usar o IRONLab para fins comerciais sem autorização por escrito;
g) praticar qualquer conduta das cláusulas 6 e 7.

## 6. Propriedade intelectual

6.1. O IRONLab é protegido como programa de computador e obra intelectual (Lei 9.609/1998, art. 2º; Lei 9.610/1998). Isso inclui código, banco de dados, interface, textos, ícones, identidade visual e marca. Todos os direitos são reservados a [PREENCHER: titular].

6.2. O usuário recebe uma **licença de uso pessoal, limitada, revogável, não exclusiva e intransferível**, válida enquanto tiver conta ativa e apenas para os fins da cláusula 5 (Lei 9.609/1998, art. 9º).

6.3. Salvo nos casos expressamente permitidos em lei, é proibido:
- copiar, modificar, traduzir ou adaptar o aplicativo;
- **descompilar, desmontar ou fazer engenharia reversa** do aplicativo;
- criar obras derivadas;
- remover avisos de propriedade;
- sublicenciar, vender, alugar ou distribuir o aplicativo.

6.4. **Dados da equipe pertencem à equipe.** O IRONLab não reivindica propriedade sobre eles e apenas os trata para prestar o serviço (cláusula 8).

6.5. Fotos e imagens de hubs, motores e componentes exibidas no aplicativo pertencem aos seus titulares. **O IRONLab não é afiliado, patrocinado nem endossado pela *FIRST*®, pela REV Robotics ou por qualquer fabricante citado.** *FIRST*® e FIRST® Tech Challenge são marcas de seus respectivos titulares.

## 7. Segurança e condutas proibidas

7.1. É proibido testar, contornar, desativar ou violar mecanismos de autenticação, autorização, criptografia ou limites de uso. Também é proibido interceptar comunicações do aplicativo ou acessar os servidores por meios não oferecidos pela interface.

7.2. O usuário fica ciente de que a **invasão de dispositivo informático** é crime (Código Penal, art. 154-A, Leis 12.737/2012 e 14.155/2021). Também é crime a violação de direitos de autor de programa de computador (Lei 9.609/1998, art. 12). O IRONLab poderá comunicar as autoridades e preservar registros para esse fim.

7.3. **Divulgação responsável.** Quem encontrar uma falha de segurança deve comunicá-la a [PREENCHER: e-mail de segurança] e deve:
- não explorar a falha além do mínimo necessário para demonstrá-la;
- não acessar dados de terceiros;
- não divulgá-la antes da correção.

Quem agir de boa-fé dessa forma não será alvo de medidas do IRONLab por causa da comunicação.

## 8. Dados pessoais e registros

8.1. O tratamento de dados pessoais segue a **Política de Privacidade**, de acordo com a LGPD (Lei 13.709/2018).

8.2. Em cumprimento ao Marco Civil da Internet, o IRONLab guarda os **registros de acesso à aplicação** (data, hora e endereço IP) por, no mínimo, **6 meses**, em ambiente controlado e seguro (Lei 12.965/2014, art. 15). Esses registros só são fornecidos a terceiros mediante ordem judicial.

8.3. A Administração pode consultar os dados de uma equipe para dar suporte, apurar violações destes Termos ou cumprir obrigação legal. Toda ação administrativa fica **registrada em auditoria**.

## 9. Suspensão e encerramento

9.1. O IRONLab pode **suspender** uma conta ou uma equipe inteira nos seguintes casos:
- descumprimento destes Termos ou do Termo de Responsabilidade do Técnico;
- informações falsas no pedido de adesão;
- risco à segurança do serviço ou de outras equipes;
- falta de autorização dos responsáveis para estudante menor de idade;
- ordem de autoridade competente.

9.2. Sempre que possível e sem prejuízo à segurança, o técnico é **avisado do motivo** e pode apresentar esclarecimentos em até [PREENCHER: 10] dias. Com base neles, a Administração pode reativar o acesso.

9.3. A suspensão **bloqueia o acesso sem apagar dados**. Persistindo a violação, a conta ou a equipe pode ser encerrada.

9.4. A equipe pode pedir o **encerramento** a qualquer momento pelo e-mail [PREENCHER]. Cada usuário pode pedir o encerramento da própria conta. Os dados são eliminados conforme a Política de Privacidade (Marco Civil, art. 7º, X; LGPD, arts. 15 e 16).

## 10. Funcionamento do serviço

10.1. O IRONLab é oferecido **"no estado em que se encontra"**. Buscamos mantê-lo disponível, seguro e correto, mas não garantimos funcionamento ininterrupto ou livre de erros. Também não garantimos compatibilidade com todos os equipamentos e versões de software do robô.

10.2. **Telemetria, diagnósticos, alertas e sugestões são apoio à decisão.** Eles não substituem a inspeção física do robô, as regras oficiais da competição nem as instruções de segurança dos fabricantes. As decisões sobre o robô, incluindo o manuseio de baterias e partes elétricas, são da equipe e de seus responsáveis adultos.

10.3. O acesso **sem internet** funciona por período limitado e depende de nova validação quando houver conexão.

10.4. O IRONLab pode alterar, incluir ou remover funcionalidades. Mudanças que afetem significativamente o uso serão comunicadas com antecedência razoável.

## 11. Responsabilidade

11.1. O usuário responde pelos danos que causar por uso indevido do IRONLab ou por violação destes Termos (Código Civil, arts. 186 e 927). Os pais ou responsáveis respondem pelos atos dos filhos menores, nos termos da lei (Código Civil, art. 932, I).

11.2. Na extensão permitida por lei, o IRONLab não responde por:
- danos indiretos;
- perda de dados causada por uso indevido ou por falha de equipamentos da equipe;
- interrupções causadas por terceiros ou por força maior;
- resultados em competições.

11.3. Nada nestes Termos exclui ou limita direitos garantidos pela LGPD ou, quando aplicável, pelo Código de Defesa do Consumidor (Lei 8.078/1990, arts. 25 e 51). Em caso de dúvida, as cláusulas serão interpretadas a favor do usuário (CDC, art. 47).

## 12. Alterações destes Termos

12.1. Estes Termos podem ser atualizados. Cada versão recebe número e data e fica disponível no aplicativo.

12.2. Mudanças relevantes, especialmente as que reduzam direitos ou ampliem o uso de dados, são **destacadas** no aviso de atualização. O uso continua bloqueado até o **novo aceite** (LGPD, art. 9º, §2º; CDC, art. 6º, III).

12.3. Quem não aceitar a nova versão pode pedir o encerramento da conta e a eliminação dos dados.

## 13. Disposições gerais

13.1. A tolerância a um descumprimento não significa renúncia ao direito de exigir o cumprimento.

13.2. Se alguma cláusula for considerada inválida, as demais continuam válidas.

13.3. Estes Termos são regidos pelas leis da República Federativa do Brasil.

13.4. Fica eleito o foro da comarca de [PREENCHER] (CPC, art. 63). Quando o usuário for consumidor, prevalece o foro do seu domicílio (CDC, art. 101, I).

## 14. Contato

[PREENCHER: nome do responsável] · [PREENCHER: e-mail] · [PREENCHER: endereço para correspondência, se houver]
$iron_terms$, '5bd5b02a5dd0e2a990d8077a48109ef4f4218aa6be6712af6f77cea17511fcc9', true);
update public.iron_terms_versions set active = false where kind = 'privacidade' and active;
insert into public.iron_terms_versions (kind, version, body_md, sha256, active)
values ('privacidade', '1.0-minuta', $iron_terms$# Política de Privacidade do IRONLab

**Versão 1.0 · vigente a partir de [PREENCHER: data]** · minuta para revisão jurídica
Elaborada conforme a Lei Geral de Proteção de Dados Pessoais (**LGPD — Lei 13.709/2018**), o Marco Civil da Internet (Lei 12.965/2014), o Estatuto da Criança e do Adolescente (Lei 8.069/1990) e as normas da Autoridade Nacional de Proteção de Dados (ANPD).

---

### Resumo em linguagem simples

> - Coletamos **só o necessário** para a sua equipe usar o laboratório: seu nome, seu e-mail, a sua equipe e o que a equipe registra sobre o robô.
> - **Não vendemos dados, não mostramos anúncios e não montamos perfis seus.**
> - Os dados da sua equipe **só são vistos pela sua equipe** e, quando preciso para suporte, pela Administração. Todo acesso da Administração fica registrado.
> - Para estudantes menores de 18 anos, pedimos a **autorização de um dos pais** e coletamos o mínimo: nome e e-mail.
> - Você pode pedir para **ver, corrigir ou apagar** seus dados a qualquer momento.
> - Se acontecer um vazamento que traga risco, **avisamos você e a ANPD**.
>
> Este resumo existe para atender à LGPD, art. 14, §6º, e art. 9º. O texto completo está abaixo.

---

## 1. Quem é responsável pelos seus dados

| Papel (LGPD, art. 5º) | Quem |
|---|---|
| **Controlador**: decide sobre o tratamento | [PREENCHER: nome ou razão social], [PREENCHER: CPF/CNPJ], [PREENCHER: endereço] |
| **Encarregado** ou **canal de comunicação** com os titulares (art. 41; Res. CD/ANPD 2/2022, art. 11) | [PREENCHER: nome] · [PREENCHER: e-mail de privacidade] |
| **Operadores**: tratam dados em nome do controlador | Supabase Inc. (banco de dados, autenticação e e-mails do serviço); Cloudflare Inc. (verificação anti-robô do formulário de adesão) |

> ⚠ Verificar: se o IRONLab se enquadrar como agente de tratamento de pequeno porte (Res. CD/ANPD 2/2022), fica dispensado de nomear encarregado, mas **deve manter o canal de comunicação** acima.

## 2. Princípios que seguimos

O tratamento observa a boa-fé e os princípios do art. 6º da LGPD:
- **finalidade** e **adequação**: os dados são usados só para operar o laboratório da equipe;
- **necessidade**: coletamos o mínimo;
- **livre acesso** e **transparência**: esta Política e os pedidos de titular;
- **qualidade dos dados**;
- **segurança**, **prevenção**, **não discriminação** e **responsabilização e prestação de contas**: registros de aceite e de auditoria.

## 3. Dados que coletamos, para quê e com que base legal

| Dados | De quem | Finalidade | Base legal (LGPD) |
|---|---|---|---|
| Dados da equipe: nome, número FTC, instituição e tipo, cidade/UF, temporada, ano de início, estimativa de estudantes, hardware, uso pretendido, como conheceu | Equipe (formulário) | Analisar o pedido de adesão e definir as vagas | Procedimentos preliminares a contrato (art. 7º, V) |
| Dados do responsável: nome, e-mail, telefone, vínculo com a equipe, declaração de maioridade | Técnico | Analisar o pedido, criar a conta de técnico e manter contato sobre a equipe | Procedimentos preliminares e execução de contrato (art. 7º, V) |
| Dados de conta: nome de exibição, e-mail, papel, equipe, situação | Todos | Autenticar, controlar permissões e identificar o autor de cada registro | Execução de contrato (art. 7º, V) |
| Dados de estudantes menores de idade: nome de exibição e e-mail | Estudante, via técnico | Permitir o uso pelo estudante | Consentimento específico de um dos pais ou responsável (art. 14, §1º), coletado pela instituição de ensino e confirmado pelo técnico; para adolescentes, também a execução de contrato no **melhor interesse** (art. 14, *caput*; Enunciado CD/ANPD 1/2023) |
| Aceites: versão e código de verificação de cada documento, declarações, data e hora | Todos | Comprovar o aceite e o cumprimento da lei | Cumprimento de obrigação legal e exercício regular de direitos (art. 7º, II e VI) |
| Dados da equipe no laboratório: mapas, manutenção (com autor), sessões, telemetria do robô | Equipe | Prestar o serviço | Execução de contrato (art. 7º, V) |
| Presença: quem está com um robô da equipe aberto agora (nome de exibição e papel), mostrada só aos colegas da equipe e **não armazenada** | Membros da equipe | Evitar que duas pessoas mudem a mesma peça sem saber | Execução de contrato (art. 7º, V) |
| Registros de acesso à aplicação: data, hora, IP | Todos | Cumprir o Marco Civil (art. 15) e garantir a segurança | Obrigação legal (art. 7º, II) |
| Registros de auditoria: quem fez qual ação administrativa | Técnico, Administração | Segurança, prevenção de fraude e prestação de contas | Legítimo interesse (art. 7º, IX, e art. 10) e exercício regular de direitos (art. 7º, VI) |
| IP e sinal anti-robô no envio do formulário | Quem envia | Evitar spam e abuso | Legítimo interesse (art. 7º, IX) |
| Dados guardados no dispositivo: sessão, perfil e cópia dos dados para uso offline | Todos | Permitir o uso temporário sem internet | Execução de contrato (art. 7º, V) |

**O que não fazemos:**
- não coletamos documentos de identidade, CPF de estudantes, dados de saúde, biometria, geolocalização nem dados de pagamento;
- **não tratamos dados pessoais sensíveis** (art. 5º, II);
- **não usamos dados para publicidade**, não criamos **perfis comportamentais** e não vendemos nem alugamos dados;
- **não tomamos decisões automatizadas** que afetem pessoas (art. 20). Diagnósticos e alertas do robô se referem a equipamentos, não a pessoas.

A **telemetria** se refere ao **robô** (tensão, corrente, rotação, temperatura e similares), não às pessoas.

## 4. Legítimo interesse

Quando usamos o legítimo interesse (segurança, auditoria e antiabuso), avaliamos que:
- o tratamento é **necessário** e **esperado** pelo usuário;
- ele se limita ao mínimo;
- ele não prevalece sobre os direitos e liberdades dos titulares, em especial de adolescentes.

O registro dessa avaliação fica disponível à ANPD (LGPD, art. 10, §3º).

## 5. Crianças e adolescentes

5.1. O IRONLab é usado por equipes de robótica com estudantes adolescentes. Por isso, aplicamos a proteção reforçada do **art. 14 da LGPD**, do **ECA** (Lei 8.069/1990, arts. 4º e 17) e da **Constituição** (art. 227), sempre no **melhor interesse** do estudante.

5.2. Medidas adotadas:

a) **autorização de um dos pais ou do responsável legal** antes do convite de qualquer estudante menor de 18 anos. Ela é coletada pela **instituição de ensino** da equipe e **confirmada pelo técnico**, que se compromete a verificar se cobre o uso do IRONLab (art. 14, §§ 1º e 5º). O consentimento é colhido mesmo para adolescentes, ainda que a ANPD admita outras bases legais (Enunciado CD/ANPD 1/2023), por ser a opção **mais protetiva**;
b) **minimização**: do estudante, só o nome de exibição e o e-mail;
c) **privacidade por padrão**: o estudante só é visível para a própria equipe e, dentro dela, os colegas não veem o e-mail;
d) nenhuma publicidade, perfilamento, venda de dados, conteúdo público, chat aberto ou contato com pessoas de fora da equipe;
e) **informação clara e acessível** (art. 14, §6º), com o resumo no topo desta Política;
f) **supervisão por adulto**: o técnico responsável gerencia, suspende e remove as contas, e os pais ou responsáveis podem exercer os direitos do estudante a qualquer momento (seção 8).

5.3. Desde 17/03/2026 está em vigor o **ECA Digital (Lei 15.211/2025)**, aplicável a produtos e serviços de tecnologia direcionados a crianças e adolescentes ou de **acesso provável** por eles (art. 1º). As medidas acima foram desenhadas com base na proteção por padrão e na supervisão por adulto previstas nessa lei.

> ⚠ Verificar com advogado quais deveres específicos do ECA Digital alcançam o IRONLab, que não é rede social, jogo nem loja de aplicativos, e acompanhar a regulamentação da ANPD. Pontos a conferir: ferramentas de supervisão parental, aferição de idade e vinculação de contas de adolescentes a um responsável.

## 6. Com quem compartilhamos

| Destinatário | O que recebe | Por quê |
|---|---|---|
| **Supabase** (operador) | Todos os dados armazenados no serviço | Hospedagem do banco de dados, autenticação e envio de e-mails transacionais |
| **Cloudflare** (operador) | Sinal anti-robô e IP no envio do formulário | Bloquear spam no formulário de adesão |
| **Membros da mesma equipe** | Nome e papel dos colegas; dados da equipe | Trabalho em equipe |
| **Técnico da equipe** | Também o e-mail dos estudantes da equipe | Gestão das contas |
| **Administração do IRONLab** | Dados necessários ao suporte, à análise de pedidos e à segurança, com registro em auditoria | Operar o serviço |
| **Autoridades** | O que for exigido | Cumprimento de lei ou ordem judicial (art. 7º, II e VI) |

**Nenhuma equipe tem acesso a dados de outra equipe.** O próprio servidor impõe essa separação, não só o aplicativo.

**Transferência internacional (arts. 33 a 36).** Os operadores podem processar dados fora do Brasil. A transferência ocorre com base em [PREENCHER: cláusulas-padrão contratuais da ANPD (Res. CD/ANPD 19/2024) ou outro mecanismo válido]. A região de armazenamento principal é [PREENCHER: região do projeto Supabase].

## 7. Por quanto tempo guardamos

| Dado | Prazo | Fundamento |
|---|---|---|
| Pedido de adesão **recusado** | 12 meses após a recusa | Permitir novo pedido e apurar abusos (art. 16, II e IV) |
| Conta e dados da equipe | Enquanto a equipe estiver ativa | Execução do contrato (art. 15, I) |
| Após encerramento da equipe ou da conta | Eliminados ou anonimizados em até **90 dias** | Marco Civil, art. 7º, X; LGPD, arts. 15 e 16 |
| Registros de acesso à aplicação | **6 meses** (mínimo legal) | Marco Civil, art. 15 |
| Registros de aceite e auditoria | **5 anos** após o fim da relação | Exercício regular de direitos (art. 16, I e II; Código Civil, art. 206, §5º, I) |
| Registro de incidentes de segurança | **5 anos** | Res. CD/ANPD 15/2024 |
| Sessão e perfil no dispositivo | Até sair da conta ou expirar o acesso offline | — |
| Robôs da equipe no servidor (inclusive os arquivados pelo técnico), com o autor da última alteração | Enquanto a equipe estiver ativa | Execução do contrato (art. 15, I) |
| Robôs e sessões de teste no dispositivo | Até a própria pessoa excluí-los ou limpar os dados do navegador | Dados locais da conta |
| Convites não aceitos | Removidos após **7 dias** sem uso, liberando a vaga | Minimização (art. 6º, III) |

> ⚠ Verificar: prazos sugeridos, a confirmar na revisão jurídica.

## 8. Seus direitos (art. 18) e como exercê-los

Você, ou um dos pais ou o responsável legal, no caso de estudante menor de idade, pode pedir:

1. confirmação de que tratamos seus dados;
2. acesso aos dados;
3. correção de dados incompletos, inexatos ou desatualizados;
4. anonimização, bloqueio ou eliminação de dados desnecessários, excessivos ou tratados em desconformidade com a LGPD;
5. portabilidade;
6. eliminação dos dados tratados com base em consentimento;
7. informação sobre com quem compartilhamos;
8. informação sobre a possibilidade de não consentir e suas consequências;
9. revogação do consentimento (art. 8º, §5º);
10. oposição a tratamento irregular (art. 18, §2º).

**Como pedir:** pelo e-mail [PREENCHER: e-mail de privacidade] ou por meio do técnico da equipe. Podemos pedir informações para **confirmar a identidade** de quem solicita, para proteger os seus dados.

**Prazo:** a confirmação e o acesso em formato simplificado são imediatos. A **declaração completa** é entregue em até **15 dias** (art. 19, II). Para agentes de pequeno porte, os prazos podem ser contados em dobro (Res. CD/ANPD 2/2022).

**Reclamação:** você pode reclamar à **ANPD** (gov.br/anpd) e aos órgãos de defesa do consumidor (art. 18, §§ 1º e 8º).

**Revogação do consentimento** de um dos pais leva à **suspensão e exclusão** da conta do estudante. Os registros de manutenção que ele fez na equipe passam a mostrar "ex-integrante".

## 9. Segurança

9.1. Adotamos medidas técnicas e administrativas para proteger os dados (LGPD, arts. 46 a 49; Decreto 8.771/2016, art. 13):
- **criptografia** em trânsito (HTTPS/TLS) e em repouso, pelo provedor;
- senhas guardadas apenas pelo serviço de autenticação, **nunca em texto aberto**;
- **acesso aos dados somente por funções do servidor** que conferem a equipe e o papel de quem pede, com o banco fechado ao acesso direto;
- **isolamento entre equipes** imposto pelo servidor;
- **registro em auditoria** das ações administrativas;
- **menor privilégio**: cada pessoa só acessa o que seu papel exige;
- revisão periódica de permissões e da segurança.

9.2. **Incidentes.** Se ocorrer um incidente de segurança que possa acarretar **risco ou dano relevante** aos titulares, comunicaremos a **ANPD e os titulares afetados** em até **3 dias úteis** a partir do conhecimento de que ele afetou dados pessoais. Para agentes de pequeno porte, o prazo é em dobro. Todos os incidentes são registrados por 5 anos (LGPD, art. 48; Res. CD/ANPD 15/2024).

## 10. Dados no seu dispositivo

Para funcionar sem internet por tempo limitado, o IRONLab guarda no seu dispositivo a sessão e o seu perfil. Os robôs, os registros de manutenção e as sessões de teste da sua conta também ficam no dispositivo, separados por conta: quem entrar com outra conta no mesmo computador não os vê.

Um robô só sai do dispositivo quando alguém da equipe usa **"Enviar para a equipe"**. A partir daí ele fica guardado também no servidor, acessível **somente aos membros ativos da equipe**, que o editam juntos em tempo real; o servidor registra quem fez a última alteração. Para continuar editando sem internet, o dispositivo guarda uma cópia do robô e as alterações ainda não enviadas, que são enviadas ao reconectar. As sessões de teste continuam apenas no dispositivo.

Ao **sair da conta**, a sessão e o perfil são removidos do dispositivo. Os robôs e as sessões de teste continuam guardados para a sua conta, para quando você entrar de novo. Em computadores compartilhados, para apagar também esses dados, exclua os robôs em **Projetos** antes de sair ou limpe os dados do navegador. Excluir um robô da equipe do dispositivo não o apaga do servidor; o técnico pode arquivá-lo.

## 11. Alterações desta Política

Mudanças relevantes geram nova versão, **destacada** no aplicativo, que precisa ser aceita no acesso seguinte (art. 8º, §6º, e art. 9º, §2º). Versões anteriores ficam disponíveis mediante pedido.

## 12. Contato

Dúvidas e pedidos sobre privacidade: **[PREENCHER: e-mail de privacidade]**.
$iron_terms$, 'be2fe9618745c194e29e8fc08b1ad3c187f7a830b731e1d0416301b5df4c4bb1', true);
update public.iron_terms_versions set active = false where kind = 'responsabilidade_tecnico' and active;
insert into public.iron_terms_versions (kind, version, body_md, sha256, active)
values ('responsabilidade_tecnico', '1.0-minuta', $iron_terms$# Termo de Responsabilidade do Técnico

**Versão 1.0 · vigente a partir de [PREENCHER: data]** · minuta para revisão jurídica
Aceito eletronicamente pelo responsável que envia o Formulário de Adesão e de novo no primeiro acesso como técnico.

---

### Resumo em linguagem simples

> Como técnico, você é o **adulto responsável pela sua equipe no IRONLab**. Você se compromete a:
> - informar a verdade no pedido;
> - convidar **só estudantes da sua equipe**, cada um com e-mail próprio;
> - **confirmar que a escola tem a autorização dos pais** de cada estudante menor de idade antes do convite;
> - **remover quem sair** da equipe;
> - não emprestar sua conta;
> - **avisar o IRONLab** se algo der errado.
>
> Se você não cumprir esses compromissos, a equipe pode ser suspensa.

---

## 1. Qualificação

Nome completo: ______________________________________
E-mail: ________________________ Telefone: ________________
Vínculo com a equipe: ( ) professor(a) ( ) mentor(a) ( ) coordenador(a) ( ) pai, mãe ou responsável legal de integrante ( ) outro: __________
Equipe: ______________________ Número FTC: ________
Instituição: __________________________________________

*(No aplicativo esses campos vêm preenchidos a partir do Formulário de Adesão.)*

## 2. Declarações

Declaro, sob as penas da lei, que:

2.1. sou **maior de 18 anos** e plenamente capaz (Código Civil, art. 5º);

2.2. tenho **vínculo real** com a equipe indicada e estou de fato envolvido(a) nas atividades dela;

2.3. as informações do Formulário de Adesão são **verdadeiras, exatas e completas**, e as manterei atualizadas. Estou ciente de que prestar informação falsa pode configurar crime (Código Penal, art. 299) e leva à recusa ou ao encerramento do acesso;

2.4. quando a equipe pertence a uma instituição (escola, ONG ou outra), tenho **autorização** dela para cadastrar a equipe no IRONLab, ou a obterei antes de convidar estudantes;

2.5. li e aceito os **Termos de Uso** e estou ciente da **Política de Privacidade**.

## 3. Gestão das contas da equipe

Comprometo-me a:

3.1. convidar **somente integrantes reais da equipe**, cada um com o **próprio e-mail**, dentro do número de vagas concedido;

3.2. **não compartilhar** minha conta de técnico nem permitir que outra pessoa a use;

3.3. **excluir**, em até [PREENCHER: 15] dias, a conta de quem deixar a equipe, liberando a vaga. A suspensão bloqueia o acesso, mas mantém a vaga ocupada;

3.4. pedir mais vagas **somente pelo aplicativo**, sem criar contas por outros meios para contornar o limite;

3.5. revisar, ao menos **uma vez por temporada**, a lista de integrantes e remover quem não participa mais;

3.6. orientar os estudantes sobre os Termos de Uso, a Política de Privacidade e o uso seguro e respeitoso do IRONLab.

## 4. Estudantes menores de idade

Ciente da proteção especial prevista na Constituição (art. 227), no ECA (Lei 8.069/1990), na LGPD (art. 14) e no ECA Digital (Lei 15.211/2025), comprometo-me a:

4.1. **antes de convidar** qualquer estudante menor de 18 anos, **confirmar com a instituição de ensino** que ela possui a autorização de um dos pais ou do responsável legal para a participação do estudante na equipe;

4.2. verificar se essa autorização **abrange o uso de ferramentas digitais** como o IRONLab e o tratamento do nome e do e-mail do estudante. Se não abranger, providenciar com a instituição uma autorização complementar **específica**, antes do convite (LGPD, art. 14, §1º);

4.3. quando solicitado pelo IRONLab, **obter da instituição a comprovação** dessa autorização em até [PREENCHER: 5] dias úteis. A guarda do documento fica com a instituição, conforme as regras dela;

4.4. **suspender imediatamente** a conta do estudante e avisar o IRONLab se souber que a autorização foi **revogada** ou se o estudante deixou a instituição;

4.5. encaminhar ao IRONLab, em até [PREENCHER: 5] dias úteis, qualquer pedido de pais ou responsáveis para acesso, correção ou exclusão de dados (LGPD, art. 18);

4.6. não inserir no IRONLab dados pessoais de estudantes além do necessário: nada de fotos de pessoas, documentos, endereços ou telefones de estudantes.

## 5. Segurança e incidentes

Comprometo-me a:

5.1. usar uma **senha forte e exclusiva** para o IRONLab e mantê-la em sigilo;

5.2. **sair da conta** em computadores compartilhados, como os do laboratório e da escola;

5.3. comunicar a [PREENCHER: e-mail de segurança], **em até 24 horas** depois de saber do fato:
- suspeita de acesso indevido à minha conta ou à de um estudante;
- perda de dispositivo com sessão aberta;
- uso do IRONLab em desacordo com os Termos por alguém da equipe;
- qualquer incidente que envolva dados pessoais.

A comunicação rápida permite que o IRONLab cumpra o prazo legal de comunicação à ANPD (Res. CD/ANPD 15/2024);

5.4. não tentar acessar dados de outras equipes nem contornar as proteções do IRONLab, e orientar os estudantes a fazer o mesmo (Termos de Uso, cláusulas 6 e 7).

## 6. Natureza da responsabilidade

6.1. Estou ciente de que o IRONLab, como **controlador**, permanece responsável pelo tratamento dos dados pessoais. Ao gerir as contas e coletar as autorizações, atuo como **responsável pela equipe** perante o IRONLab, seguindo as instruções deste Termo.

6.2. Respondo pelos danos que causar por descumprimento deste Termo, na forma da lei (Código Civil, arts. 186 e 927).

## 7. Consequências do descumprimento

O descumprimento deste Termo pode levar, conforme a gravidade:
- a **advertência**;
- à **suspensão** da minha conta ou da **equipe inteira**;
- à **nomeação de outro técnico** pela Administração;
- ao **encerramento** do acesso;

sem prejuízo de outras medidas legais. Sempre que possível, serei avisado(a) do motivo e poderei apresentar esclarecimentos (Termos de Uso, cláusula 9).

## 8. Substituição do técnico

Se eu deixar a equipe, avisarei o IRONLab com antecedência para que outro responsável seja nomeado. Só a Administração faz a troca. Até a nomeação, continuo responsável pelas contas da equipe. Informarei ao novo técnico, ou ao IRONLab, o contato na instituição responsável pelas autorizações.

## 9. Vigência

Este Termo vale enquanto eu for técnico da equipe. A obrigação do item 4.5 continua pelo prazo nele indicado.

---

## Declarações marcadas no Formulário de Adesão

Cada caixa é registrada com a versão do documento, a data e a hora:

- [ ] Li e aceito os **Termos de Uso** (v1.0).
- [ ] Li e estou ciente da **Política de Privacidade** (v1.0).
- [ ] Li e aceito este **Termo de Responsabilidade do Técnico** (v1.0).
- [ ] Declaro que as informações deste pedido são **verdadeiras**.
- [ ] Declaro ser **maior de 18 anos** e responsável pelas contas dos estudantes da equipe.
- [ ] Antes de convidar estudantes menores de idade, confirmarei que a **instituição tem a autorização dos pais ou responsáveis** cobrindo o uso do IRONLab.
- [ ] Removerei do IRONLab quem **deixar a equipe**.

*Estudantes aceitam, no primeiro acesso, apenas os Termos de Uso e a ciência da Política de Privacidade.*
$iron_terms$, 'c678d3753642a20bd11d5af2634323db444bd695d12d7794951990953cbf5cf9', true);
commit;
