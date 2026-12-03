# Modelos de e-mail em português

O Supabase envia os convites e as redefinições de senha com um texto padrão em inglês ("Accept the invite"). Para trocar pelo texto abaixo:

1. Supabase → projeto de produção → **Authentication → Emails → Templates**.
2. Escolha o modelo (**Invite user** ou **Reset password**).
3. Cole o **Subject** e o **Message body** (corpo em HTML) indicados abaixo e salve.

Mantenha `{{ .ConfirmationURL }}` exatamente como está: é o link de acesso. Ele só leva ao site certo quando **Authentication → URL Configuration** tem:

- **Site URL:** `https://ironlab-sand.vercel.app`
- **Redirect URLs:** `https://ironlab-sand.vercel.app/**`

Sem isso, o link abre `localhost:3000`, dá erro, e o link já fica gasto.

## Invite user (convite)

**Subject:**

```text
Seu acesso ao IRONLab
```

**Message body:**

```html
<h2>Boas-vindas ao IRONLab</h2>
<p>Você foi convidado(a) para usar o IRONLab, o laboratório digital da sua equipe FTC.</p>
<p><a href="{{ .ConfirmationURL }}">Criar minha senha e entrar</a></p>
<p>O link só pode ser usado uma vez e expira depois de um tempo. Se ele não funcionar, peça um novo convite ao técnico da equipe (ou à Administração do IRONLab, se você for o técnico).</p>
<p>Se você não esperava este convite, ignore este e-mail.</p>
```

## Reset password (redefinir senha)

**Subject:**

```text
Redefinir sua senha do IRONLab
```

**Message body:**

```html
<h2>Redefinir senha</h2>
<p>Recebemos um pedido para criar uma nova senha para a sua conta do IRONLab.</p>
<p><a href="{{ .ConfirmationURL }}">Criar nova senha</a></p>
<p>O link só pode ser usado uma vez e expira depois de um tempo. Se não foi você quem pediu, ignore este e-mail: sua senha atual continua valendo.</p>
```

## Quando o link do convite não funcionou

Se a pessoa clicou no convite e caiu numa página de erro (por exemplo, por causa do `localhost:3000`), a conta já foi ativada, mas ficou sem senha conhecida. Ela deve abrir o site, clicar em **Esqueci minha senha** e seguir o e-mail de redefinição.
