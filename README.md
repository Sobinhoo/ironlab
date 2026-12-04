# IRONLab

**Mapa elétrico, telemetria ao vivo e histórico de manutenção de robôs FTC.** Desenvolvido pela MCI Lab.

O IRONLab mostra o sistema elétrico do robô sobre as fotos reais do REV Control Hub e dos Expansion Hubs: cada motor e servo aparece ligado à sua porta. Conectado ao Wi-Fi do robô, o mapa ganha vida: os cabos acendem, cada cartão mostra RPM e potência, e o diagnóstico avisa quando um motor recebe potência mas não gira.

## O que ele faz

| Área | Recursos |
| --- | --- |
| **Mapa** | Hubs com portas clicáveis (M0–M3, S0–S5), importação da configuração do Robot Controller, cadastro manual, organização automática, desfazer/refazer, minimapa e grade magnética. |
| **Portas** | Conflitos encontrados automaticamente (nome FTC ou endereço repetido, porta inexistente), boas práticas de ligação, sugestão de porta para o próximo motor ou servo e notas com lembrete no mapa. |
| **Telemetria** | Leitura HTTP da ponte do OpMode, estados honestos (aguardando OpMode, telemetria parada, reconectando), bateria com limites configuráveis, latência, leituras fora do mapa e simulador para treinar sem hardware. |
| **Diagnóstico** | Alerta de possível travamento (potência alta com RPM baixo por um tempo), regras ajustáveis. |
| **Sessões de teste** | Gravação a 1 amostra/s (até 30 min), métricas, gráficos, comparação entre sessões e exportação CSV (Excel em português). |
| **Manutenção** | Ocorrências e intervenções por atuador, com autor, situação e vínculo entre elas; visão consolidada do robô. |
| **Relatório** | Relatório da temporada (ficha do robô, sessões, manutenção e equipe) em PDF e CSV; relatório da Administração geral. |
| **Instalação** | Passo a passo da ponte do robô no Android Studio (FTC SDK), no OnBotJava e nos Blocos. |
| **Projetos** | Biblioteca de robôs com salvamento automático, duplicação, exportação/importação JSON e robôs da equipe editados juntos em tempo real. |
| **Tarefas** | Quadro da equipe (a fazer, em andamento, concluídas) com responsável, prazo, prioridade e área; arrastar entre colunas, filtro "Comigo" e avisos de atraso. |
| **Diário de engenharia** | Registros datados com objetivo, o que foi feito, próximos passos, duração e participantes; revisão do técnico; PDF para o portfólio e CSV. |
| **Trilha de aprendizagem** | Dez lições curtas com quiz (hubs, energia, configuração, motores, servos, fiação, OpModes, telemetria, manutenção e diário); o técnico acompanha a equipe. |
| **Equipes e acesso** | Pedido de adesão público com captcha, aprovação pela Administração geral, técnico e vagas de estudante por equipe, termos versionados com aceite registrado, convites, recuperação de senha, suspensão, auditoria, acesso offline, cores do mapa por equipe, verificação em duas etapas e limite de aparelhos por conta. |

Atalhos: `Ctrl K` (paleta de comandos), `Ctrl S`, `Ctrl Z` / `Ctrl Shift Z`, `Delete`, `F`, `1`–`9` e `0` (áreas), `?`.

## Começando

Requisitos: Node.js 22 ou mais recente.

```bash
npm install
cp .env.example .env   # preencha VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY
npm run dev
```

Sem Supabase à mão? Em desenvolvimento, crie `.env.development.local` com `VITE_DEV_AUTH_BYPASS=true` para entrar com um perfil local. Isso não tem efeito no build de produção.

| Script | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento em http://localhost:5173 |
| `npm run build` | Verificação de tipos e build de produção em `dist/` |
| `npm test` | Testes unitários (Vitest) |
| `npm run lint` | Oxlint |
| `npm run db:start` / `db:test` | Supabase local (Docker) e testes de permissão no banco (pgTAP) |
| `npm run test:integration` | Teste de corrida de vagas (requer `db:start`) |
| `npm run terms:build` | Gera a migração dos termos a partir de `docs/termos/` |
| `npm run desktop:dev` / `desktop:build` | App desktop Windows (Tauri 2) |

## Conectando ao robô

1. Ligue o computador ao Wi-Fi criado pelo Control Hub.
2. Inicie no robô o OpMode que publica a telemetria (porta padrão 8765).
3. No IRONLab, clique em **Desconectado** na barra superior, confira IP (`192.168.43.1`) e porta e clique em **Conectar**.

O formato do JSON esperado está em [docs/telemetria.md](docs/telemetria.md). Navegadores bloqueiam HTTP a partir de páginas HTTPS; para usar com o robô, prefira o app desktop ou `http://localhost`.

Sem robô por perto, escolha **Simulador** no mesmo painel: ele gera leituras para os componentes do mapa, inclusive bateria descarregando e um travamento a cada 45 s.

## Estrutura

```
src/
  app/          estado: projeto, telemetria, sessões, preferências, atalhos
  auth/         login, sessão, termos, pedido de adesão, equipe, acesso offline
  admin/        painel da Administração geral
  components/
    map/        canvas React Flow, hubs e cartões de atuadores
    inspector/  fichas do atuador, do hub e cadastro
    views/      Telemetria, Sessões, Manutenção
    shell/      barra superior, navegação, barra de status, paleta
    sheets/     Projetos, Preferências, Ajuda
    ui/         diálogo, toasts, confirmação, componentes básicos
  services/     ponte HTTP do Control Hub e simulador
  utils/        parser da configuração FTC, diagnóstico, layout, armazenamento
  styles/       tokens de design e folhas por área
supabase/       migrações, testes pgTAP e Edge Functions
docs/termos/    termos de uso, privacidade, termo do técnico e formulário de adesão
src-tauri/      app desktop
```

## Dados e privacidade

Mapas, manutenções e sessões ficam **neste dispositivo** (localStorage e IndexedDB), separados por conta. O Supabase guarda contas, equipes, pedidos de adesão, aceites de termos, auditoria, registros de acesso (6 meses, Marco Civil), os robôs enviados para a equipe, as tarefas, o diário de engenharia e o progresso na trilha. Veja a [Política de Privacidade](docs/termos/politica-de-privacidade.md). Exporte o JSON do robô para fazer backup.

## Documentação

- [Autenticação e Supabase](docs/autenticacao.md)
- [Gestão de pessoas e equipes](docs/user-management.md)
- [Como uma equipe entra no IRONLab](docs/equipes/como-solicitar-acesso.md)
- [Guia da Administração geral](docs/equipes/guia-administracao.md)
- [Editar o robô em equipe](docs/equipes/edicao-em-equipe.md)
- [Tarefas, Diário e Trilha](docs/equipes/trabalho-em-equipe.md)
- [Segurança](docs/seguranca.md)
- [Termos e fundamentação legal](docs/termos/README.md)
- [Telemetria e simulador](docs/telemetria.md)
- [App desktop](docs/desktop.md)
- [Histórico de versões](CHANGELOG.md)
