# IRONLab desktop — instalação e limitações

## Web / StackBlitz
1. Importe o ZIP ou copie o projeto para o repositório.
2. Execute `npm install` e `npm run build`.
3. Adicione seu próprio `.env` local com `VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co` e `VITE_SUPABASE_ANON_KEY=...` (chave publishable). **O ZIP não contém `.env`**.
4. Execute `npm run dev`.

## Instalador pronto (Windows 10 e 11)
Os instaladores de cada versão ficam nas **Releases** do repositório (`IRONLab_<versão>_x64-setup.exe`). Eles são gerados pelo workflow **IRONLab - Windows Desktop** quando uma release é publicada no GitHub (ou manualmente, em Actions → Run workflow), já com o servidor de produção e o endereço do site (`VITE_PUBLIC_WEB_URL`). O instalador ainda não é assinado: no aviso "O Windows protegeu o computador", use **Mais informações → Executar assim mesmo**.

No desktop, **Solicitar acesso para minha equipe** abre o formulário no navegador padrão (a verificação anti-robô do Cloudflare só é liberada para o domínio do site). A janela do app continua sem exibir páginas externas; só o site público é repassado ao navegador.

## Desktop Windows (Tauri 2) — compilar por conta própria
Para compilar é necessário ambiente Windows com Node.js, Rust, Microsoft C++ Build Tools e WebView2.
1. Clone o repositório num PC com permissões de instalação.
2. Instale dependências: `npm install`.
3. Teste no navegador: `npm run build`.
4. Teste desktop: `npm run desktop:dev`.
5. Gere instalador: `npm run desktop:build` (em Windows, NSIS/MSI).
6. Para distribuir, configure assinatura, atualização, testes de rede e segurança.

**Atenção:** O Windows WebView2 pode impor restrições de CORS/HTTP para o Hub. Não foi incluído bypass inseguro. Se ocorrer bloqueio, a próxima etapa é criar um comando nativo Tauri com escopo restrito de IP/porta e timeout, validado contra o firmware do Hub.

Proteções do app desktop (CSP, nenhuma permissão nativa para a página, navegação bloqueada, hub só na rede local, binário sem símbolos): veja [seguranca.md](seguranca.md). No Linux, o build precisa de `libwebkit2gtk-4.1-dev`, `libayatana-appindicator3-dev` e `librsvg2-dev`.

## Situação na v0.31

- Ping: tempo da própria requisição HTTP de telemetria (não é RSSI).
- Bateria: indicadores com limites ajustáveis em Preferências; não mede saúde da bateria.
- Atalhos de teclado e paleta de comandos (`Ctrl K`) disponíveis; a lista está em Ajuda.
- Projetos ficam na biblioteca local com salvamento automático; sessões de teste no IndexedDB.
- Acesso offline por até 7 dias depois do último login validado (ver [autenticacao.md](autenticacao.md)).

## Ainda não implementado

- Captura de RSSI real do Wi-Fi (exige comando nativo).
- Comando nativo Tauri para HTTP com escopo restrito de IP e porta, caso o WebView2 bloqueie o Hub.
- Executável assinado e testado no Windows (veja "O que depende de você" em [seguranca.md](seguranca.md)).
- Atualização automática assinada.
