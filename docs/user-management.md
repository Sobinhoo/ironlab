# Gestão de integrantes — IRONLab

Abra pelo menu da conta (avatar no canto superior direito) → **Integrantes e acessos**. Disponível para proprietário e administradores, com conexão à internet.

## Publicação

1. Aplique ao banco, em ordem: `supabase/schema.sql` (projeto novo), `supabase/grants.sql` e `supabase/migrations/20261023_fix_profile_guard_auth_deletion.sql`.
2. Publique as Edge Functions com verificação de JWT **habilitada**:
   ```bash
   supabase functions deploy invite-member
   supabase functions deploy delete-member
   ```
3. Configure os segredos `SUPABASE_URL`, `SUPABASE_ANON_KEY` e `SUPABASE_SERVICE_ROLE_KEY` no ambiente das funções. Nunca exponha a service role em variáveis `VITE_*` nem no app desktop.
4. Em **Authentication → URL Configuration**, cadastre o endereço onde o IRONLab web roda (por exemplo `http://localhost:5173`). Os links de convite e de recuperação voltam para ele.

## Ações

| Ação | Quem pode | Observações |
| --- | --- | --- |
| Convidar | Proprietário e administradores | Só o proprietário convida administradores. O convidado define a senha pela tela do próprio IRONLab. |
| Alterar função | Proprietário e administradores | Ninguém altera o proprietário nem a própria função. |
| Suspender / reativar | Proprietário e administradores | Bloqueia o acesso sem apagar dados. Prefira esta opção. |
| Excluir | Proprietário; administradores só excluem não administradores | Permanente. Exige digitar o nome do integrante para confirmar. |

## Garantias e limitações

- A autorização real está no banco (RLS e o trigger `profile_guard`) e nas Edge Functions; a interface apenas evita ações inválidas.
- `delete-member` valida o JWT, consulta o perfil ativo de quem chama, recusa autoexclusão e exclusão do proprietário, e só permite ao proprietário excluir administradores.
- A exclusão remove o usuário de `auth.users`; o perfil sai por CASCADE. Um registro `profile.delete` com o estado anterior fica em `audit_logs`.
- Faça backup e teste em homologação antes de excluir contas reais.
- Registros de manutenção ficam nos dispositivos da equipe com o nome do autor; a exclusão da conta não os apaga.
