# Autenticação — IRONLab (React + Supabase)

O `AuthGate` protege todo o aplicativo: sem uma sessão válida, o mapa não abre. O cliente usa apenas a API REST do Supabase com a chave **publishable/anon**; nada de service role no app.

## Configuração do projeto Supabase

O banco é versionado em `supabase/migrations/` e testado com pgTAP (`npm run db:test`). Para publicar, siga a seção **Implantação** do [guia da Administração](equipes/guia-administracao.md). Pontos essenciais:

- **Authentication → Providers → Email:** desative o cadastro público (*Allow new users to sign up*). As contas só nascem por convite.
- **Authentication → URL Configuration:** defina o *Site URL* e as *Redirect URLs* onde o IRONLab roda (ex.: `http://localhost:5173`).
- **Authentication → Multi-Factor:** deixe o **TOTP (App Authenticator)** habilitado (é o padrão). É ele que permite a verificação em duas etapas; no ambiente local, `supabase/config.toml` já habilita.
- **Edge Functions:** `submit-team-request` (sem JWT), `approve-team-request`, `invite-member` e `delete-member`.

### Desenvolvimento local

```bash
npm run db:start   # Supabase local (Docker)
npm run db:test    # testes de permissão no banco
npm run test:integration   # corrida de vagas
```

## Variáveis do app

`.env` na raiz (modelo em `.env.example`):

```
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...
VITE_TURNSTILE_SITE_KEY=0x4AAAA...   # captcha do formulário de adesão
```

Reinicie o Vite depois de alterar o `.env`.

## Fluxos

| Fluxo | Como funciona |
| --- | --- |
| Login | E-mail e senha. As mensagens do Supabase aparecem traduzidas (senha incorreta, muitas tentativas…). Em seguida, `iron_me` traz o perfil, a equipe, os termos pendentes e se a conta usa a verificação em duas etapas. |
| Verificação em duas etapas | Opcional por conta (recomendada para técnicos e Administração). Ativada em Minha conta → Segurança com qualquer aplicativo autenticador (QR code ou chave). Com ela ativa, todo login pede o código de 6 dígitos; até o código ser confirmado (sessão `aal2`), o servidor recusa as funções do app. Quem perdeu o celular pede à Administração geral para remover. |
| Aparelho | Depois do login, o app registra o aparelho na sessão (`iron_device_checkin`): um identificador aleatório guardado só no aparelho, cujo hash fica no servidor. Cada conta tem um limite de aparelhos ativos (padrão 3, ajustável por equipe). No limite, a pessoa escolhe um aparelho para desconectar. Enquanto o app está aberto, o aparelho avisa o servidor a cada 10 minutos. |
| Aparelho desconectado | Desconectar um aparelho (pela própria pessoa ou pela Administração) apaga a sessão dele no Supabase Auth; na próxima chamada, o app daquele aparelho volta para o login com o aviso "Este aparelho foi desconectado". |
| Termos | No primeiro acesso e a cada nova versão, a pessoa aceita os termos do seu papel antes de usar o app. O servidor também confere o aceite em cada função. |
| Pedido de adesão | "Solicitar acesso para minha equipe", na tela de login: formulário público com captcha ([guia](equipes/como-solicitar-acesso.md)). |
| Renovação | O token é renovado automaticamente 90 s antes de expirar, enquanto o app está aberto. |
| Convite | O e-mail leva de volta ao IRONLab, que reconhece o link e pede para o convidado **definir a senha**. |
| Recuperação | "Esqueci minha senha" envia um link; ao abri-lo, o IRONLab pede a **nova senha**. Links expirados mostram uma explicação. |
| Minha conta | Aba **Conta**: troca de senha. Aba **Segurança**: verificação em duas etapas, aparelhos conectados e "Sair de todos os outros aparelhos". Aba **Acessos**: últimos acessos (90 dias) e eventos de segurança da conta. |
| Minha equipe | O técnico gerencia os estudantes; o estudante consulta. |
| Sair | Libera a vaga deste aparelho, encerra só esta sessão no servidor (os outros aparelhos continuam conectados) e limpa a sessão local. |

## Acesso offline

Ao conectar o computador ao Wi-Fi do Control Hub, a internet some. Para a equipe continuar usando mapa, telemetria e sessões:

- se o servidor estiver **inalcançável** e esta conta tiver sido validada neste dispositivo nos últimos **7 dias**, o IRONLab abre em modo offline (ícone de nuvem riscada no avatar);
- se o servidor **responder** recusando a sessão (conta suspensa, equipe suspensa, sessão revogada), o acesso é negado normalmente;
- com termos pendentes, a conta não entra offline: é preciso aceitar os termos com internet;
- de volta à internet, o app revalida sozinho; se a conta tiver sido suspensa nesse meio-tempo, a sessão é encerrada;
- Minha equipe, Administração e troca de senha ficam indisponíveis offline;
- robôs, projeto aberto e sessões de teste ficam **por conta** neste dispositivo. Os dados gravados antes da versão 0.32 vão para a primeira conta que entrar.

O primeiro acesso em cada dispositivo sempre exige internet.

## Desenvolvimento sem Supabase

Crie `.env.development.local` (ignorado pelo git) com:

```
VITE_DEV_AUTH_BYPASS=true
```

Em `npm run dev`, o app entra com um perfil local "Desenvolvimento local" (Administração geral, sem acesso ao banco). A opção é removida do build de produção (`import.meta.env.DEV` é falso).

## Problemas comuns

- "Sem permissão para esta ação": a conta não tem o papel necessário, ou a função ainda não foi publicada com `db push`.
- "Aceite os termos pendentes para continuar": entre de novo com internet e aceite os termos.
- Convite ou exclusão retornam 404: a Edge Function ainda não foi publicada.
- O link do e-mail abre outro endereço: confira *Site URL* e *Redirect URLs*.
- "Limite de aparelhos": a conta já está conectada no máximo de aparelhos. Desconecte um aparelho antigo na própria tela; aparelhos sem uso há 30 dias deixam de contar.
- "Este aparelho foi desconectado da sua conta": alguém desconectou este aparelho (a própria pessoa em outro aparelho ou a Administração). Entre de novo com a senha.
- "Este dispositivo não está registrado na sua conta": a Administração passou a exigir aparelho registrado e o app é anterior à 0.40. Atualize o app.
- Código da verificação em duas etapas recusado: o relógio do celular precisa estar no horário automático; o código muda a cada 30 segundos.
