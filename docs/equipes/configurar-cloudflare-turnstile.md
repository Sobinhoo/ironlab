# Configurar o Cloudflare Turnstile (verificação anti-robô)

O formulário **Solicitar acesso para minha equipe** usa o Cloudflare Turnstile para barrar robôs. São duas chaves:

| Chave | É secreta? | Onde fica |
|---|---|---|
| **Site Key** (chave do site) | Não. Vai dentro da página. | Vercel: variável `VITE_TURNSTILE_SITE_KEY` |
| **Secret Key** (chave secreta) | **Sim.** Nunca mande por chat, e-mail ou print. | Supabase: segredo `TURNSTILE_SECRET` das Edge Functions |

A produção (`ironlab-sand.vercel.app`) já usa um widget real. As **chaves de teste** da Cloudflare servem só para um ambiente sem widget real: elas sempre aprovam, mostram o aviso "Somente para teste" e **não protegem nada**. Nesse caso, o pedido de adesão fica protegido apenas pelos limites do banco (3 pedidos por hora por IP e 3 por dia por e-mail) e pela análise da Administração.

## Sem widget real: chaves de teste

**Não use na produção**: com a Site Key real no site, o segredo de teste deixa de combinar com ela. A Vercel precisa estar com a Site Key de teste, `1x00000000000000000000AA`, e o site precisa ter sido republicado depois da troca. Depois, configure o segredo de teste no Supabase:

1. Abra o painel do Supabase no projeto (o de produção é `avdlxtbbswwkoywsldcm`): **Edge Functions → Secrets** (endereço direto: `https://supabase.com/dashboard/project/avdlxtbbswwkoywsldcm/functions/secrets`).
2. Em **Add new secret**, preencha:
   - **Name:** `TURNSTILE_SECRET`
   - **Value:** `1x0000000000000000000000000000000AA` (é a chave **pública** de teste da Cloudflare, não é segredo)
3. Clique em **Save**. Não precisa republicar nada: a função lê o segredo a cada chamada.

Sem esse segredo, o envio do pedido mostra "O IRONLab ainda não está pronto para receber pedidos: falta configurar a verificação anti-robô no servidor".

## Com widget real (produção)

### 1. Criar o widget na Cloudflare

1. Entre (ou crie uma conta gratuita) em `https://dash.cloudflare.com`. Não precisa ter domínio na Cloudflare nem cadastrar cartão.
2. No menu lateral, abra **Turnstile**. Se não achar, use a busca do painel e digite "Turnstile".
3. Clique em **Add widget**.
4. Preencha:
   - **Widget name:** `IRONLab — pedido de adesão`
   - **Hostnames:** `ironlab-sand.vercel.app`. Digite só o domínio, sem `https://` e sem `/`. Se um dia o IRONLab ganhar domínio próprio, adicione-o aqui também (o plano gratuito aceita até 10 por widget). **Não** adicione `localhost`: o app desktop abre o formulário no navegador, no domínio do site, e a Cloudflare recomenda não liberar domínios locais em chaves de produção.
   - **Widget Mode:** **Managed** (recomendado: a Cloudflare só mostra a caixinha quando desconfia do visitante).
   - **Pre-clearance:** **No**.
5. Clique em **Create**.
6. A tela mostra a **Site Key** e a **Secret Key**. Deixe essa aba aberta para copiar nos passos seguintes.

### 2. Trocar a chave do site na Vercel

1. Em `https://vercel.com`, abra o projeto **ironlab** → **Settings** → **Environment Variables**.
2. Na variável `VITE_TURNSTILE_SITE_KEY`, clique em **⋯ → Edit**, cole a **Site Key** e salve, mantendo **Production** e **Preview** marcados.
3. Republique, porque a chave entra no site na hora do build: **Deployments** → o último deploy de **Production** → **⋯ → Redeploy**. Sem isso, o site continua com a chave antiga.

> **Faça os passos 2 e 3 um logo depois do outro.** O segredo de teste só aceita tokens das chaves de teste, e a Secret Key real só aceita tokens do próprio widget. Entre os dois passos, todo pedido é recusado com "Não foi possível confirmar que você não é um robô". Quem já estava com o formulário aberto precisa recarregar a página depois da troca.

### 3. Trocar o segredo no Supabase

1. Supabase → **Edge Functions → Secrets**.
2. Edite `TURNSTILE_SECRET` e cole a **Secret Key** real no lugar da chave de teste. Salve.

### 4. (Opcional) GitHub

O instalador desktop não mostra mais a verificação, porque abre o formulário no navegador. Se quiser manter tudo igual mesmo assim: no GitHub, **Settings → Secrets and variables → Actions → Variables → New repository variable**, com nome `TURNSTILE_SITE_KEY` e a **Site Key** como valor.

### 5. Testar

1. Abra uma janela anônima em `https://ironlab-sand.vercel.app/?solicitar`.
2. Preencha até a **Revisão**. O quadro da Cloudflare **não** deve mais dizer "Somente para teste".
3. Envie. O esperado é "Pedido recebido", e o pedido aparece para a Administração em **menu da conta → Administração → Pedidos**.
4. Recuse esse pedido de teste, com o motivo "teste", para ele não ficar na fila.

## Quando algo der errado

| O que aparece | Causa provável | O que fazer |
|---|---|---|
| Erro no quadro da Cloudflare (ex.: código **110200**) | O domínio não está nos **Hostnames** do widget | Confira o hostname no widget (sem `https://`). |
| O quadro ainda diz "Somente para teste" | A Site Key foi trocada na Vercel, mas o site não foi republicado | Republique (passo 2.3) e recarregue a página. |
| "Falta configurar a verificação anti-robô no servidor" | `TURNSTILE_SECRET` não existe no Supabase | Crie o segredo (passo 3). |
| "Não foi possível confirmar que você não é um robô" | Chave secreta errada, chaves de widgets diferentes ou token vencido | Veja o motivo exato no próximo passo. |

**Onde ver o motivo:** Supabase → **Edge Functions → submit-team-request → Logs**. A linha "Turnstile recusou o token" traz o código da Cloudflare:

- `invalid-input-secret`: a Secret Key está errada ou com espaço sobrando.
- `invalid-input-response`: o token não é desse widget. Normalmente, o site no ar está com a Site Key de um widget e o Supabase com a Secret Key de outro (ou uma delas é a de teste). Se a Site Key acabou de ser trocada na Vercel, confira se o site foi republicado.
- `timeout-or-duplicate`: o token venceu (mais de 5 minutos) ou foi usado duas vezes. Basta enviar de novo; a verificação recomeça sozinha.
