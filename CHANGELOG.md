# Histórico de versões

## 0.31.0 — dezembro de 2026

Redesenho completo da interface e reorganização do código, preservando a essência: mapa sobre as fotos reais dos hubs REV, identidade preto/grafite/verde e as mesmas regras de telemetria.

### Interface
- Nova estrutura de aplicativo: barra superior compacta, navegação lateral (Mapa, Telemetria, Sessões, Manutenção), ficha lateral encaixada e barra de status.
- Design system próprio: tokens de cor, tipografia Archivo embarcada (funciona sem internet), componentes consistentes; fim das ~2.400 linhas de CSS com sobreposições `!important`.
- Mapa ao vivo: cabos animados quando há telemetria, RPM, potência e posição direto nos cartões, portas do hub coloridas pelo estado.
- Paleta de comandos (`Ctrl K`), atalhos de teclado, toasts com **Desfazer**, confirmações acessíveis no lugar de `window.confirm`.
- Tela de login com a identidade da marca; tema de alto contraste completo e persistente; layout para celular.
- Favicon e título próprios (antes eram os do template Vite).

### Novidades
- **Simulador de telemetria**: treina a equipe e demonstra o app sem o robô, com bateria descarregando e travamento simulado.
- **Visão Telemetria**: bateria com histórico, enlace, alertas, blocos por motor com gráfico, servos ao vivo, comparação rápida e leituras que chegam do robô mas não estão no mapa.
- **Visão Manutenção**: ocorrências e intervenções de todos os atuadores, com filtros e busca.
- **Ficha do hub**: renomear, ver portas ocupadas, adicionar componentes, remover Expansion Hub.
- Registros de manutenção com **autor** e responsável pela conclusão.
- Desfazer/refazer no mapa e **organização automática** do layout.
- Telemetria de servos na ficha (antes recebida, mas nunca exibida).
- **Regras de diagnóstico** ajustáveis (antes fixas no código).
- Sessões no IndexedDB (até 50 sessões; o localStorage enchia com 4), migração automática das antigas.
- Registro de conexão com transições de estado e alertas, exportável.

### Funcionalidades que estavam documentadas e faltavam
- Edge Function **`delete-member`** e ação **Excluir** com confirmação digitando o nome (descritas em `docs/user-management.md`, mas ausentes).
- Tela para **definir a senha** ao abrir links de convite e de recuperação (antes o link caía no app e era ignorado).
- **Acesso offline** por até 7 dias no Wi-Fi do robô.
- Renovação automática do token com o app aberto.
- **Minha conta** para todas as funções (antes só administradores conseguiam trocar a senha).

### Correções
- "Novo robô" apagava o projeto atual; agora ele fica na biblioteca. "Salvar como" também podia perder o original.
- O indicador mostrava "Alterações locais" para sempre após qualquer edição.
- Servos novos eram posicionados uns sobre os outros; Expansion Hubs manuais sobrepunham o Control Hub.
- Backspace com o Control Hub selecionado o apagava sem volta.
- Importação podia associar duas peças à mesma identidade (e ao mesmo histórico).
- Ping fazia uma segunda requisição ao hub a cada 5 s; agora mede a própria leitura.
- Tema de alto contraste não era reaplicado ao abrir o app.
- `index.html` apontava para um ícone inexistente; configuração do lint não era lida (`_oxlintrc.json`).
- Lockfile fora de sincronia com o `package.json` (quebrava `npm ci`).

### Engenharia
- `App.tsx` de 2.393 linhas dividido em hooks (`useProject`, `useTelemetry`, `useSessions`, `usePreferences`) e componentes por área.
- 39 testes unitários (Vitest) para parser FTC, diagnóstico, sessões, telemetria, simulador, layout, biblioteca e autenticação.
- Lint sem avisos; CI no GitHub Actions com lint, testes e build; build desktop usa `npm ci`.
- Versão única a partir do `package.json`; bibliotecas separadas em chunks.
- Removidos código morto (`DiagnosticPanel`) e sobras do template.

## Versões anteriores

- [0.29.0 — cabeçalho](docs/releases/v0.29.0-cabecalho.md)
- [0.28.5 — interface](docs/releases/v0.28.5-interface.md)
- [0.28.3 — identidade visual](docs/releases/v0.28.3-identidade-visual.md)
- [0.27.1 — perfil de motor](docs/releases/v0.27.1-perfil-de-motor.md)
- [0.27 — preparação desktop](docs/releases/v0.27-pre-desktop.md)
- [0.25.6 — telemetria](docs/releases/v0.25.6-telemetria.md)
