import { Download, ExternalLink } from 'lucide-react';
import type { TelemetryLogEntry } from '../../app/useTelemetry';
import { formatClock } from '../../lib/format';
import { downloadFile } from '../../utils/testSessions';
import { PUBLIC_WEB_URL } from '../../lib/platform';
import { shortcutSummary } from '../../app/views';
import Dialog from '../ui/Dialog';

type Props = {
  log: TelemetryLogEntry[];
  onClearLog: () => void;
  onClose: () => void;
};

const SHORTCUTS: [string, string][] = [
  ['Ctrl K', 'Buscar comandos, componentes e projetos'],
  ['Ctrl S', 'Salvar agora'],
  ['Ctrl Z', 'Desfazer alteração no mapa'],
  ['Ctrl Shift Z', 'Refazer'],
  ['Delete', 'Remover o componente ou a nota selecionada'],
  ['F', 'Enquadrar o robô'],
  ['0–9', shortcutSummary()],
  ['Esc', 'Fechar painel ou diálogo'],
  ['?', 'Abrir esta ajuda'],
];

const PAYLOAD = `{
  "status": "running",
  "timestamp": 1733000000000,
  "batteryVoltage": 12.84,
  "monitor": { "profile": "lab" },
  "motors": [{
    "name": "frontLeft", "port": 0,
    "ticks": 1520, "ticksPerSecond": 2790.5,
    "ticksPerRev": 537.7, "rpm": 311.4,
    "power": 0.82
  }],
  "servos": [
    { "name": "clawServo", "port": 0,
      "type": "standard", "position": 0.42 }
  ]
}`;

export default function HelpSheet({ log, onClearLog, onClose }: Props) {
  return (
    <Dialog title="Ajuda" description="Como usar o IRONLab no laboratório e na competição." variant="sheet" onClose={onClose}>
      <div className="sheet-stack">
        <section className="sheet-section">
          <h3 className="section-title">Primeiros passos</h3>
          <ol className="steps">
            <li>
              <strong>Monte o mapa.</strong> Importe a configuração do Robot Controller (log .txt) ou clique em + nas portas
              do hub para cadastrar motores e servos.
            </li>
            <li>
              <strong>Confira os nomes FTC.</strong> Cada componente precisa do mesmo nome usado no hardwareMap; é por ele
              que a telemetria encontra o componente.
            </li>
            <li>
              <strong>Conecte.</strong> Ligue o computador ao Wi-Fi do Control Hub, inicie o OpMode de telemetria e use
              Conectar na barra superior. Sem robô, use o simulador.
            </li>
            <li>
              <strong>Grave e registre.</strong> Grave sessões de teste para comparar ajustes e registre ocorrências e
              manutenções na ficha de cada atuador.
            </li>
          </ol>
        </section>

        <section className="sheet-section" id="atalhos">
          <h3 className="section-title">Atalhos de teclado</h3>
          <dl className="shortcuts">
            {SHORTCUTS.map(([keys, label]) => (
              <div key={keys} className="shortcuts__row">
                <dt>
                  {keys.split(' ').map((key) => (
                    <kbd key={key} className="kbd">
                      {key}
                    </kbd>
                  ))}
                </dt>
                <dd>{label}</dd>
              </div>
            ))}
          </dl>
          <p className="field__hint">No macOS, use ⌘ no lugar de Ctrl.</p>
        </section>

        <section className="sheet-section">
          <h3 className="section-title">Formato da telemetria</h3>
          <p className="field__hint">
            A ponte pronta para o robô (Android Studio, OnBotJava ou Blocos) está na área <strong>Instalação</strong>. Ela
            responde HTTP GET na porta configurada com este JSON. Enquanto o OpMode não começa, responda{' '}
            <code>{'{"status":"waiting"}'}</code>. O perfil <code>lab</code> faz o IRONLab ler 4 vezes por segundo; os demais, 1.
          </p>
          <pre className="code-block">{PAYLOAD}</pre>
        </section>

        <section className="sheet-section">
          <div className="section-title">
            <span>
              Registro de conexão <small>Local e temporário</small>
            </span>
            <span className="button-row">
              <button
                type="button"
                className="btn btn--sm"
                disabled={!log.length}
                onClick={() =>
                  downloadFile(
                    log.map((entry) => `${new Date(entry.time).toISOString()} [${entry.tone}] ${entry.message}`).join('\n'),
                    'ironlab-conexao.log',
                    'text/plain;charset=utf-8'
                  )
                }
              >
                <Download /> Exportar
              </button>
              <button type="button" className="btn btn--sm btn--ghost" disabled={!log.length} onClick={onClearLog}>
                Limpar
              </button>
            </span>
          </div>
          {log.length === 0 ? (
            <p className="subtle small">Nenhum evento nesta sessão. Os eventos aparecem ao conectar.</p>
          ) : (
            <ol className="event-log">
              {[...log].reverse().map((entry) => (
                <li key={entry.id} className={`event-log__item event-log__item--${entry.tone}`}>
                  <time className="tabular">{formatClock(entry.time)}</time>
                  <span>{entry.message}</span>
                </li>
              ))}
            </ol>
          )}
        </section>

        <section className="sheet-section">
          <h3 className="section-title">Baixar o IRONLab</h3>
          <p className="field__hint">
            Instalador para Windows e instruções para instalar no celular (Android e iPhone):{' '}
            <code>{PUBLIC_WEB_URL || 'https://ironlab-sand.vercel.app'}/baixar</code>
          </p>
        </section>

        <section className="sheet-section">
          <h3 className="section-title">Referências REV</h3>
          <a className="ref-link" href="https://docs.revrobotics.com/duo-control/" target="_blank" rel="noreferrer">
            Documentação do sistema de controle REV DUO <ExternalLink aria-hidden="true" />
          </a>
          <a
            className="ref-link"
            href="https://docs.revrobotics.com/duo-control/control-system-overview/control-hub-basics"
            target="_blank"
            rel="noreferrer"
          >
            Control Hub: conceitos básicos <ExternalLink aria-hidden="true" />
          </a>
          <p className="field__hint">Confira orientação, pinagem e tensão na documentação oficial antes de ligar componentes.</p>
        </section>
      </div>
    </Dialog>
  );
}
