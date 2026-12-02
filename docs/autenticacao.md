# Autenticação — IRONLab (React + Supabase)

O `AuthGate` protege todo o aplicativo: sem uma sessão válida, o mapa não abre. O cliente usa apenas a API REST do Supabase com a chave **publishable/anon**; nada de service role no app.

## Configuração do projeto Supabase

O banco é versionado em `supabase/migrations/` e testado com pgTAP (`npm run db:test`). Para publicar, siga a seção **Implantação** do [guia da Administração](equipes/guia-administracao.md). Pontos essenciais:

- **Authentication → Providers → Email:** desative o cadastro público (*Allow new users to sign up*). As contas só nascem por convite.
- **Authentication → URL Configuration:** defina o *Site URL* e as *Redirect URLs* onde o IRONLab roda (ex.: `http://localhost:5173`).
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
| Login | E-mail e senha. As mensagens do Supabase aparecem traduzidas (senha incorreta, muitas tentativas…). Em seguida, `iron_me` traz o perfil, a equipe e os termos pendentes. |
| Termos | No primeiro acesso e a cada nova versão, a pessoa aceita os termos do seu papel antes de usar o app. O servidor também confere o aceite em cada função. |
| Pedido de adesão | "Solicitar acesso para minha equipe", na tela de login: formulário público com captcha ([guia](equipes/como-solicitar-acesso.md)). |
| Renovação | O token é renovado automaticamente 90 s antes de expirar, enquanto o app está aberto. |
| Convite | O e-mail leva de volta ao IRONLab, que reconhece o link e pede para o convidado **definir a senha**. |
| Recuperação | "Esqueci minha senha" envia um link; ao abri-lo, o IRONLab pede a **nova senha**. Links expirados mostram uma explicação. |
| Minha conta | Qualquer pessoa troca a própria senha e sai. |
| Minha equipe | O técnico gerencia os estudantes; o estudante consulta. |
| Sair | Revoga o refresh token no servidor e limpa a sessão local. |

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
