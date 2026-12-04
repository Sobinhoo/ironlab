# Gestão de pessoas e equipes — IRONLab

Desde a versão 0.32, o IRONLab é organizado **por equipe**.

| Papel | Quem | Onde gerencia |
|---|---|---|
| **Administração geral** | Mantenedores do IRONLab | Menu da conta → **Administração** ([guia](equipes/guia-administracao.md)) |
| **Técnico** | 1 adulto responsável por equipe | Menu da conta → **Minha equipe** |
| **Estudante** | Até o número de vagas da equipe | Menu da conta → **Minha equipe** (só leitura) |

Como uma equipe entra: [docs/equipes/como-solicitar-acesso.md](equipes/como-solicitar-acesso.md).

## Ações

| Ação | Quem pode | Observações |
|---|---|---|
| Aprovar ou recusar equipe | Administração geral | Aprovar cria a equipe e convida o técnico por e-mail. |
| Definir vagas | Administração geral | Não pode ficar abaixo das vagas ocupadas. |
| Convidar estudante | Técnico (própria equipe) | Bloqueado quando as vagas acabam. O convite ocupa vaga. |
| Convidar técnico | Administração geral | Um técnico ativo por equipe. |
| Suspender / reativar | Técnico (estudantes da equipe); Administração geral (qualquer conta não protegida) | Bloqueia o acesso sem apagar dados. |
| Excluir | Técnico (estudantes da equipe); Administração geral (qualquer conta não protegida, exceto a própria) | Permanente; exige digitar o nome. Libera a vaga. |
| Transferir de equipe | Administração geral | A pessoa perde o acesso à equipe antiga. |
| Suspender equipe | Administração geral | Todos os integrantes perdem o acesso. |
| Cores do mapa | Técnico (própria equipe) | Paleta pronta ou cinco cores (`#RRGGBB`). Vale só para o mapa da equipe; a marca IRONLab, o crédito da IronHide e as cores de estado não mudam. Fica na auditoria. |
| Verificação em duas etapas | Cada pessoa, para a própria conta | Minha conta → Segurança. Recomendada para técnicos e Administração. |
| Remover a verificação em duas etapas de alguém | Administração geral | Para quem perdeu o celular do autenticador. Não vale para a própria conta nem para contas protegidas. Fica na auditoria. |
| Desconectar aparelho | A própria pessoa (Minha conta → Segurança); Administração geral (Administração → Segurança) | Encerra a sessão do aparelho na hora. |
| Limite de aparelhos por conta | Administração geral | Padrão 3 (de 1 a 20), com limite próprio por equipe. Aparelhos sem uso há 30 dias não contam. |
| Exigir aparelho registrado | Administração geral | Recusa sessões de versões do app anteriores à 0.40. |
| Tarefas: criar, editar e mover | Qualquer integrante da equipe | O responsável precisa ser integrante ativo. Até 2.000 tarefas por equipe. |
| Tarefas: excluir | Quem criou a tarefa; técnico (qualquer tarefa da equipe) | |
| Diário: escrever | Qualquer integrante da equipe | Os participantes precisam ser da equipe. Até 3.000 registros por equipe. |
| Diário: editar ou excluir | Quem escreveu; técnico (qualquer registro da equipe) | Se o autor editar um registro revisado, ele volta para "A revisar". |
| Diário: marcar como revisado | Técnico (própria equipe) | |
| Trilha: registrar a nota do quiz | Cada pessoa, para a própria conta | Vale a melhor nota; 70% conclui a lição. |
| Trilha: ver o progresso da equipe | Técnico (própria equipe) | Estudantes veem só o próprio progresso. |

## Garantias

- **O banco é fechado ao app.** Nenhuma tabela pode ser lida ou escrita diretamente com a chave pública. Tudo passa por funções do servidor (`iron_*`) que conferem conta ativa, equipe ativa, papel e termos aceitos. A interface só evita cliques inválidos.
- **Os limites de vagas valem no banco.** A equipe é travada durante o convite, e cliques simultâneos não ultrapassam o limite. Há um teste automático de corrida para isso.
- As Edge Functions só fazem o que exige a service role (convites e exclusão em `auth.users`, captcha) e delegam as regras às funções `iron_svc_*`, testadas com pgTAP em `supabase/tests/`.
- Toda ação administrativa fica em `audit_logs`.
- **Aparelhos e verificação em duas etapas também valem no banco.** Cada função confere, além do papel, se a sessão confirmou o código (quando a conta usa duas etapas) e se o aparelho não foi desconectado. As Edge Functions aplicam a mesma conferência (`iron_session_check`).
- **Tarefas, diário e trilha seguem as mesmas regras.** Cada função confere a equipe de quem chama; uma equipe nunca lê nem altera os dados de outra. Quem edita uma versão antiga de uma tarefa ou registro recebe um aviso em vez de apagar a mudança do colega. Guia de uso: [Tarefas, Diário e Trilha](equipes/trabalho-em-equipe.md).

Publicação e segredos: veja a seção **Implantação** do [guia da Administração](equipes/guia-administracao.md) e [supabase/functions/README.md](../supabase/functions/README.md).
