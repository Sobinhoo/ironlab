# Edge Functions do IRONLab

| Função | JWT | Quem chama | O que faz |
|---|---|---|---|
| `submit-team-request` | **não** (`--no-verify-jwt`) | Formulário público | Captcha + validação → `iron_svc_submit_team_request` |
| `approve-team-request` | sim | Administração geral | Convida o técnico → `iron_svc_approve_team_request` (cria equipe e perfil) |
| `invite-member` | sim | Técnico (estudantes da própria equipe) ou Administração geral | Convida → `iron_svc_add_member` (confere papel e vagas com a equipe travada) |
| `delete-member` | sim | Técnico (estudantes da própria equipe) ou Administração geral | `iron_svc_check_delete` → exclui a conta em `auth.users` |

As regras de permissão ficam no banco, nas funções `iron_svc_*`, e são testadas com pgTAP em `supabase/tests/`. As funções Deno só fazem o que exige a service role ou acesso público: captcha, convites e exclusão em `auth.users`. Se a etapa no banco falhar, o usuário recém-convidado é apagado.

Erros do banco viram respostas HTTP da seguinte forma: `42501` → **403**, `P0001` → **409**, qualquer outro → **500**, com mensagem genérica.

## Segredos (`supabase secrets set`)

- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`: já existem nas funções hospedadas.
- `TURNSTILE_SECRET` (**obrigatório**): chave secreta do widget do Cloudflare Turnstile. Sem ela, `submit-team-request` responde **503** com a mensagem "falta configurar a verificação anti-robô no servidor" e registra `TURNSTILE_SECRET ausente` nos logs da função.
- `IP_HASH_SALT` (opcional): texto aleatório longo. O IP de quem envia o pedido é guardado só como hash; sem esta variável, o sal é a `SUPABASE_SERVICE_ROLE_KEY`, que também nunca sai do servidor.
- `TURNSTILE_VERIFY_URL`: **somente para testes locais**. Nunca defina em produção.

## Roteiro de verificação manual (Supabase local)

Pré-requisitos:
- `npm run db:start`;
- cada função servida na porta 8000. Use `supabase functions serve`, ou `deno run --node-modules-dir=none --allow-net --allow-env supabase/functions/<nome>/index.ts` com as variáveis acima.

```bash
API=http://127.0.0.1:54321
FN=http://127.0.0.1:8000          # ou $API/functions/v1/<nome>
ANON=<ANON_KEY de `supabase status`>
token() { curl -s "$API/auth/v1/token?grant_type=password" -H "apikey: $ANON" \
  -H 'Content-Type: application/json' -d "{\"email\":\"$1\",\"password\":\"$2\"}" | jq -r .access_token; }
```

1. **Aprovar** um pedido `pending`, com o admin geral logado:
   `curl -X POST $FN -H "Authorization: Bearer $(token admin@... senha)" -d '{"request_id":"…","seat_limit":2}'`
   → **200** `{ok:true, team_id}`. O e-mail de convite chega ao Mailpit (http://127.0.0.1:54324).
2. **Convidar estudantes até lotar**, com o técnico logado (`invite-member`), usando `{"email":"…","display_name":"…"}` duas vezes
   → **200** e depois **200**. O terceiro convite → **409** "Sua equipe não tem vagas livres.", e o usuário criado é apagado.
3. **Técnico excluindo estudante de outra equipe** (`delete-member`, `{"user_id":"…"}`) → **403**.
