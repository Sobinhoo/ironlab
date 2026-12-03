# Segurança do IRONLab

Este documento explica o que protege os dados das equipes e o que ainda depende de ações fora do código.

## O princípio: o aplicativo não guarda segredos

Qualquer programa que roda no computador de alguém pode ser aberto e estudado. Isso vale para o app desktop (Tauri), para Electron, para apps nativos e para sites. Esconder o código só atrasa quem quer estudá-lo. Por isso, a proteção do IRONLab **não depende do código do app**:

- O app só tem a **chave pública** do Supabase. Ela não dá acesso a nada sozinha.
- **Nenhuma tabela** é acessível com essa chave. Toda leitura e escrita passa por funções do servidor que conferem, a cada chamada, quem é a pessoa, de que equipe ela é, qual o seu papel e se aceitou os termos.
- Quem copiar o app, mudar o código ou chamar a API "na mão" só consegue fazer o que a própria conta já pode fazer pela interface.

Testes automáticos garantem isso: `supabase/tests/090_privileges.test.sql` falha se alguma tabela ou função nova ficar aberta sem estar na lista aprovada.

## Camadas

| Camada | O que faz | Onde |
|---|---|---|
| Banco fechado | Tabelas sem acesso direto; só funções com regras | `supabase/migrations/` |
| Isolamento entre equipes | Cada função confere a equipe de quem chama | idem; testes `0xx`–`110` |
| Tempo real privado | Só membros ativos da equipe entram no canal do robô; ninguém publica mudanças falsas (elas saem do próprio banco) | `20261203000900_iron_robots.sql` |
| Edge Functions | Convites e exclusões com as regras conferidas no banco antes de agir | `supabase/functions/` |
| Captcha e limites | Pedido de adesão com Turnstile e limite por IP | `submit-team-request` |
| Termos e auditoria | Aceite versionado com hash; ações administrativas registradas | `iron_core_terms`, `iron_admin` |
| Build conferido | O build falha se tiver chave secreta, mapa de código ou atalho de desenvolvimento | `scripts/check-dist.mjs` |
| App desktop | Veja abaixo | `src-tauri/` |

## App desktop (Tauri 2)

O Tauri foi mantido: ele usa o navegador do próprio sistema (WebView2 no Windows), gera instaladores pequenos e tem um modelo de permissões mais restrito que o Electron. As proteções:

- **Nenhuma API nativa liberada para a página** (`capabilities/default.json` sem permissões). Mesmo que alguém consiga injetar código na interface, ele não lê arquivos, não executa programas e não acessa o sistema.
- **Política de conteúdo (CSP) estrita**: só roda o código do próprio app (mais o captcha da Cloudflare). A página só conversa com o Supabase (HTTPS/WSS) e com o hub na rede local.
- **Hub só na rede local**: o app recusa endereços de hub fora da rede local (10.x, 172.16–31.x, 192.168.x, 127.x, 169.254.x), então a telemetria não pode ser desviada para a internet.
- **Navegação bloqueada**: a janela só exibe o próprio app. Links e redirecionamentos para fora são barrados (`src-tauri/src/lib.rs`, com teste).
- **Binário de distribuição sem símbolos** (`strip`, LTO, `panic = "abort"`) e **build sem mapas de código-fonte**.
- **Sessão por conta**: os dados locais ficam separados por conta. Ao sair, a sessão é apagada do dispositivo.

## O que depende de você (antes de distribuir)

1. **Assinatura do instalador (Windows).** Sem assinatura, o Windows mostra "Editor desconhecido" e não há garantia de que o instalador não foi trocado. Opções: certificado de assinatura de código (Authenticode) de uma autoridade certificadora ou o Azure Trusted Signing. Configure em `bundle.windows` do `tauri.conf.json` e no CI de release.
2. **Atualização automática assinada.** Recomendada para correções de segurança chegarem rápido. Ative o plugin `tauri-plugin-updater` com um par de chaves gerado por `npx tauri signer generate`. A chave privada fica **só** nos segredos do GitHub e nunca vai para o repositório.
3. **Repositório privado.** O código não guarda segredos, mas um repositório privado reduz a exposição de detalhes internos.
4. **Supabase de produção:** ative a proteção contra senhas vazadas (plano Pro), deixe desligado o acesso público ao Realtime (Project Settings → Realtime) e use SMTP com domínio próprio.
5. **Chaves reais do Turnstile** na produção: feito em 3 de dezembro de 2026. A homologação continua com as chaves de teste, que não protegem nada.

## Como relatar um problema

Encontrou uma falha? Escreva para a Administração geral do IRONLab (contato na Política de Privacidade). Não publique os detalhes antes da correção.
