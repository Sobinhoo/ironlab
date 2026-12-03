# Modelos de e-mail em português

O Supabase envia os convites e as redefinições de senha com um texto padrão em inglês ("Accept the invite"). Para trocar pelos modelos do IRONLab:

1. Supabase → projeto de produção → **Authentication → Emails → Templates**.
2. Escolha o modelo (**Invite user** ou **Reset password**).
3. Cole o **Subject** e o **Message body** (corpo em HTML) indicados na tabela abaixo e salve.

Mantenha `{{ .ConfirmationURL }}` exatamente como está: é o link de acesso. Ele só leva ao site certo quando **Authentication → URL Configuration** tem:

- **Site URL:** `https://ironlab-sand.vercel.app`
- **Redirect URLs:** `https://ironlab-sand.vercel.app/**`

Sem isso, o link abre `localhost:3000`, dá erro, e o link já fica gasto.

Os modelos têm a identidade do IRONLab (logo, verde oficial) e destacam a **equipe IronHide (FTC 26956)**, que desenvolve e mantém o projeto. O logo vem do próprio site (`/branding/ironlab-logo.png`), então o site precisa estar no ar para ele aparecer.

Para copiar o HTML: abra o arquivo no GitHub e use o botão **Copy raw file** (ícone de copiar, no canto superior direito do arquivo).

| Modelo no Supabase | Subject | Message body |
|---|---|---|
| **Invite user** (convite) | `Boas-vindas ao IRONLab · equipe IronHide` | [emails/convite.html](emails/convite.html) |
| **Reset password** (redefinir senha) | `Redefina sua senha do IRONLab` | [emails/redefinir-senha.html](emails/redefinir-senha.html) |

Depois de salvar, mande um convite ou um "Esqueci minha senha" para você mesmo e confira o resultado no Gmail (computador e celular).

## Quando o link do convite não funcionou

Se a pessoa clicou no convite e caiu numa página de erro (por exemplo, por causa do `localhost:3000`), a conta já foi ativada, mas ficou sem senha conhecida. Ela deve abrir o site, clicar em **Esqueci minha senha** e seguir o e-mail de redefinição.
