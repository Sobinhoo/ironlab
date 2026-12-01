# Autenticação — IRONLab (React + Supabase)

O `AuthGate` protege todo o aplicativo: sem uma sessão válida, o mapa não abre. O cliente usa apenas a API REST do Supabase com a chave **publishable/anon**; nada de service role no app.

## Configuração do projeto Supabase

1. Projeto novo: execute `supabase/schema.sql` no SQL Editor. Projeto existente: **não** execute de novo.
2. Execute `supabase/grants.sql` uma vez (necessário quando a exposição automática de tabelas está desativada).
3. Execute `supabase/migrations/20261023_fix_profile_guard_auth_deletion.sql` (permite excluir contas com segurança).
4. **Authentication → Providers → Email**: desative o cadastro público (*Allow new users to sign up*), mantendo o login por e-mail.
5. **Authentication → URL Configuration**: defina o *Site URL* e adicione às *Redirect URLs* os endereços onde o IRONLab web roda (ex.: `http://localhost:5173`).
6. Crie o primeiro usuário em **Authentication → Users** e o perfil de proprietário pelo SQL Editor:
   ```sql
   insert into public.profiles(id, display_name, role) values ('UUID_DO_USUARIO', 'Administrador principal', 'owner');
   ```
7. Publique as Edge Functions `invite-member` e `delete-member` (ver [user-management.md](user-management.md)).

## Variáveis do app

`.env` na raiz (modelo em `.env.example`):

```
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=sb_publishable_...
```

Reinicie o Vite depois de alterar o `.env`.

## Fluxos

| Fluxo | Como funciona |
| --- | --- |
| Login | E-mail e senha; mensagens do Supabase traduzidas (senha incorreta, muitas tentativas…). |
| Renovação | O token é renovado automaticamente 90 s antes de expirar, enquanto o app está aberto. |
| Convite | O e-mail leva de volta ao IRONLab, que reconhece o link e pede para o convidado **definir a senha**. |
| Recuperação | "Esqueci minha senha" envia um link; ao abri-lo, o IRONLab pede a **nova senha**. Links expirados mostram uma explicação. |
| Minha conta | Todos os integrantes (não só administradores) podem trocar a própria senha e sair. |
| Sair | Revoga o refresh token no servidor e limpa a sessão local. |

## Acesso offline

Ao conectar o computador ao Wi-Fi do Control Hub, a internet some. Para a equipe continuar usando mapa, telemetria e sessões:

- se o servidor estiver **inalcançável** e esta conta tiver sido validada neste dispositivo nos últimos **7 dias**, o IRONLab abre em modo offline (ícone de nuvem riscada no avatar);
- se o servidor **responder** recusando a sessão (conta suspensa, sessão revogada), o acesso é negado normalmente;
- de volta à internet, o app revalida sozinho; se a conta tiver sido suspensa nesse meio-tempo, a sessão é encerrada;
- gestão de integrantes e troca de senha ficam indisponíveis offline.

O primeiro acesso em cada dispositivo sempre exige internet.

## Desenvolvimento sem Supabase

Crie `.env.development.local` (ignorado pelo git) com:

```
VITE_DEV_AUTH_BYPASS=true
```

Em `npm run dev`, o app entra com um perfil local "Desenvolvimento local". A opção é removida do build de produção (`import.meta.env.DEV` é falso).

## Problemas comuns

- `permission denied for table profiles`: execute `supabase/grants.sql`.
- Convite ou exclusão retornam 404: a Edge Function ainda não foi publicada.
- O link do e-mail abre outro endereço: confira *Site URL* e *Redirect URLs*.
