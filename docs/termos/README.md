# Documentação legal do IRONLab

**Versão 1.0 — publicada em 3 de dezembro de 2026**

Esta pasta reúne tudo o que uma equipe precisa ler, preencher e aceitar para usar o IRONLab, mais a fundamentação legal de cada documento.

> **Aviso.** Estes textos foram redigidos com base na legislação brasileira vigente em dezembro de 2026 e publicados por decisão do controlador **sem revisão por advogado**. Não há exigência legal de que termos de uso ou políticas de privacidade sejam revisados por advogado; a revisão continua recomendada quando possível, sobretudo nos pontos da seção 4.

---

## 1. Os documentos e quem aceita cada um

| # | Documento | Para quê | Quem aceita ou preenche | Quando |
|---|---|---|---|---|
| 1 | [Formulário de Adesão](formulario-de-adesao.md) | Pedir a entrada da equipe | Responsável (futuro técnico) | Antes da aprovação |
| 2 | [Termos de Uso](termos-de-uso.md) | Regras de uso do serviço | Técnico e estudantes | No pedido e no 1º acesso; de novo a cada nova versão |
| 3 | [Política de Privacidade](politica-de-privacidade.md) | Como os dados pessoais são tratados (LGPD) | Técnico e estudantes (ciência) | Idem |
| 4 | [Termo de Responsabilidade do Técnico](termo-de-responsabilidade-do-tecnico.md) | Deveres do adulto responsável pela equipe | Técnico | No pedido e no 1º acesso |

## 2. Como o processo funciona

```
Equipe preenche o Formulário de Adesão (1) e aceita 2, 3 e 4
        │
        ▼
Administração do IRONLab analisa  ──► recusa com motivo (pode pedir de novo)
        │ aprova e define o número de vagas
        ▼
Técnico recebe o convite por e-mail, define a senha e aceita 2, 3 e 4 de novo
        │
        ▼
Para cada estudante menor de idade: técnico confirma que há autorização
dos pais na instituição (escola) que cubra o uso do IRONLab
        │
        ▼
Técnico convida o estudante ──► estudante aceita 2 e 3 no 1º acesso
```

Todo aceite fica registrado no banco com a pessoa, a **versão exata** do documento (número e código de verificação SHA-256) e a data e hora.

## 3. Fundamentação legal

| Norma | O que determina | Onde aparece |
|---|---|---|
| **Constituição Federal**, art. 5º, X e LXXIX; art. 227 | Intimidade e vida privada; **proteção de dados pessoais como direito fundamental** (EC 115/2022); prioridade absoluta à criança e ao adolescente | Privacidade |
| **LGPD — Lei 13.709/2018** | Princípios (art. 6º), bases legais (art. 7º), consentimento (art. 8º), transparência (art. 9º), **crianças e adolescentes (art. 14)**, término e conservação (arts. 15–16), direitos do titular (arts. 18–19), transferência internacional (arts. 33–36), registro das operações (art. 37), encarregado (art. 41), segurança e incidentes (arts. 46–49), sanções (art. 52) | Privacidade, Técnico |
| **Resolução CD/ANPD nº 2/2022** | Regras para **agentes de tratamento de pequeno porte**: dispensa de encarregado mediante canal de comunicação e prazos em dobro | Privacidade §1 |
| **Resolução CD/ANPD nº 15/2024** | Comunicação de incidente à ANPD e aos titulares em **3 dias úteis** (em dobro para pequeno porte); registro de incidentes por **5 anos** | Privacidade §9, Técnico §5 |
| **Resolução CD/ANPD nº 19/2024** | Transferência internacional de dados, incluindo cláusulas-padrão contratuais | Privacidade §6 |
| **Enunciado CD/ANPD nº 1/2023** | Dados de crianças e adolescentes podem usar as bases dos arts. 7º e 11 da LGPD, **sempre no melhor interesse** deles | Privacidade §5 |
| **ECA — Lei 8.069/1990**, arts. 2º, 4º e 17 | Criança até 12 anos incompletos e adolescente de 12 a 18; proteção integral; direito ao respeito, à imagem e à identidade | Privacidade §5, Técnico §4 |
| **ECA Digital — Lei 15.211/2025** (em vigor desde 17/03/2026) | Aplica-se a serviços de tecnologia **direcionados a crianças e adolescentes ou de acesso provável por eles** (art. 1º); prevê ferramentas de supervisão parental com configuração padrão de **maior proteção** e regulamentação pela ANPD. Acompanhar a regulamentação da ANPD; o IRONLab não é rede social, jogo nem loja de aplicativos | Privacidade §5, Técnico §4 |
| **Marco Civil da Internet — Lei 12.965/2014** e **Decreto 8.771/2016** | Direitos do usuário a informações claras e à exclusão de dados ao fim da relação (art. 7º); guarda de **registros de acesso a aplicações por 6 meses** (art. 15); padrões de segurança (Decreto, art. 13) | Uso §8, Privacidade §7 |
| **Código Civil — Lei 10.406/2002**, arts. 3º, 4º, 1.634 e 932 | Menor de 16 anos é representado e de 16 a 18 é assistido pelos pais; pais respondem pelos atos dos filhos menores | Técnico §4, Uso §2 |
| **MP 2.200-2/2001**, art. 10, §2º; **Código Civil**, art. 107 | Validade de aceite e assinatura eletrônicos aceitos pelas partes; liberdade de forma | Todos (aceite no app) |
| **Lei de Software — Lei 9.609/1998**, arts. 2º, 9º e 12; **Lei de Direitos Autorais — Lei 9.610/1998** | Programa de computador protegido como obra; uso mediante licença; crime de violação de direitos do autor de programa | Uso §6–7 |
| **Código Penal**, art. 154-A (Leis 12.737/2012 e 14.155/2021) | Crime de **invasão de dispositivo informático** | Uso §7 |
| **CDC — Lei 8.078/1990**, arts. 6º, III, 46, 47, 51 e 101 (**quando aplicável**) | Informação clara, interpretação favorável ao consumidor, cláusulas abusivas, foro do consumidor | Uso §11–12 |
| **Código de Processo Civil**, art. 63 | Eleição de foro | Uso §13 |

## 4. Antes de publicar: checklist

- [x] Definir o **controlador** dos dados: pessoa física (Roberto Patrício de Almeida Sobrinho). Ainda falta avaliar com advogado a constituição de pessoa jurídica ou associação, por causa da responsabilidade pessoal.
- [ ] Confirmar se o IRONLab se enquadra como **agente de pequeno porte** (Res. CD/ANPD 2/2022). Mesmo dispensado de nomear encarregado, é obrigatório manter um **canal de comunicação** com os titulares.
- [x] Preencher os `[PREENCHER]`: nome, CPF, e-mail, encarregado, prazos, comarca (Fortaleza/CE) e região do Supabase. A data de vigência é preenchida por `npm run terms:build` no dia da publicação.
- [x] Região do projeto Supabase de produção: **us-east-1** (Estados Unidos), com cláusulas de transferência internacional da Res. CD/ANPD 19/2024 na Política.
- [ ] Elaborar o **Relatório de Impacto à Proteção de Dados (RIPD)**. Ele não é obrigatório em todos os casos, mas é recomendado por haver tratamento de dados de adolescentes.
- [ ] Confirmar com as escolas que a **autorização dos pais já coletada por elas** menciona o uso de ferramentas digitais de terceiros e o tratamento de nome e e-mail do estudante. O consentimento da LGPD, art. 14, §1º, precisa ser **específico e destacado** para a finalidade. Se a autorização da escola for genérica, ela precisa ser complementada.
- [ ] (Recomendado, quando possível) revisão por advogado, sobretudo do ECA Digital, da transferência internacional e da responsabilidade pessoal do controlador.
- [ ] **Licença do código:** o repositório no GitHub está **público** e **não tem arquivo de licença**. Sem licença, todos os direitos ficam reservados, mas qualquer pessoa consegue ler o código. Para que as cláusulas de propriedade intelectual e contra engenharia reversa tenham força prática, recomenda-se tornar o repositório **privado** e incluir um aviso de licença proprietária.
- [ ] Verificar se a marca "IRONLab" está registrada no INPI ou pode ser registrada.
- [x] Remover os avisos de revisão e a marca de minuta (a versão final se recusa a sair com eles).
- [x] Publicar os textos no app (versão 1.0, `npm run terms:build`, vigência 3/12/2026). - [ ] Guardar os PDFs datados.

## 5. Como atualizar um documento

1. Edite o texto, aumente a versão (1.0 → 1.1 para ajustes, 2.0 para mudanças relevantes) e atualize a data.
2. Publique pelo painel da Administração geral. Isso cria uma nova versão no banco e não altera a anterior.
3. No acesso seguinte, cada pessoa precisa aceitar a nova versão. Até aceitar, ela não usa o app.
4. Mudanças que reduzam direitos ou ampliem o uso de dados devem ser **destacadas** no aviso de atualização (LGPD, art. 9º, §2º; CDC, art. 6º, III).
