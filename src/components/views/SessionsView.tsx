import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, CircleStop, Download, FlaskConical, Play, Trash2 } from 'lucide-react';
import type { Sessions } from '../../app/useSessions';
import type { LiveStatus } from '../../app/types';
import { formatDate, formatDateTime, formatDuration, formatNumber, formatTimer } from '../../lib/format';
import { MAX_SAMPLES, MAX_SESSIONS, exportSessionCSV, sessionMetrics, type TestSession } from '../../utils/testSessions';
import { EmptyState } from '../ui/primitives';
import SessionChart from './SessionChart';

type Props = {
  sessions: Sessions;
  status: LiveStatus;
  now: number;
  onStart: () => void;
  onStop: () => void;
  onDelete: (session: TestSession) => void;
  onConnect: () => void;
};

export default function SessionsView({ sessions, status, now, onStart, onStop, onDelete, onConnect }: Props) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const [compare, setCompare] = useState<{ a: string; b: string }>({ a: '', b: '' });
  const active = sessions.active;
  const connected = status === 'connected';

  return (
    <div className="view">
      <header className="view__header">
        <div>
          <h1 className="view__title">Sessões de teste</h1>
          <p className="view__lead">
            Grave a telemetria (1 amostra por segundo, até {MAX_SAMPLES / 60} minutos) para comparar desempenho antes e depois de
            ajustes.
          </p>
        </div>
      </header>

      <section className={`recorder${active ? ' recorder--active' : ''}`} aria-label="Gravação">
        <label className="field recorder__name">
          <span className="field__label">Nome do teste</span>
          <input
            className="input"
            maxLength={80}
            value={sessions.label}
            disabled={Boolean(active)}
            onChange={(event) => sessions.setLabel(event.target.value)}
          />
        </label>
        <div className="recorder__status">
          {active ? (
            <>
              <span className="recorder__time tabular">
                <span className="dot dot--danger dot--pulse" /> {formatTimer(now - active.startedAt)}
              </span>
              <span className="subtle">{active.samples.length} amostras</span>
            </>
          ) : connected ? (
            <span className="subtle">Pronto para gravar.</span>
          ) : (
            <span className="subtle">
              Conecte ao robô ou ao simulador para gravar.{' '}
              <button type="button" className="link-btn" onClick={onConnect}>
                Conectar
              </button>
            </span>
          )}
        </div>
        {active ? (
          <button type="button" className="btn btn--danger-solid" onClick={onStop}>
            <CircleStop /> Encerrar e salvar
          </button>
        ) : (
          <button type="button" className="btn btn--primary" disabled={!connected} onClick={onStart}>
            <Play /> Iniciar gravação
          </button>
        )}
      </section>

      {sessions.storageError && <div className="callout callout--danger">{sessions.storageError}</div>}

      <section>
        <h2 className="section-title">
          Testes registrados{' '}
          <small>
            {sessions.sessions.length} de até {MAX_SESSIONS}, guardados neste dispositivo
            {sessions.storageKind === 'indexeddb' ? '' : ' (armazenamento limitado do navegador)'}
          </small>
        </h2>
        {!sessions.loaded ? (
          <p className="subtle">Carregando sessões…</p>
        ) : sessions.sessions.length === 0 ? (
          <EmptyState icon={<FlaskConical />} title="Nenhuma sessão gravada">
            Conecte ao robô, dê um nome ao teste e grave enquanto o OpMode roda. Use o simulador para experimentar sem hardware.
          </EmptyState>
        ) : (
          <ul className="session-list">
            {sessions.sessions.map((session) => (
              <SessionRow
                key={session.id}
                session={session}
                expanded={expanded === session.id}
                onToggle={() => setExpanded((current) => (current === session.id ? null : session.id))}
                onDelete={() => onDelete(session)}
              />
            ))}
          </ul>
        )}
      </section>

      {sessions.sessions.length >= 2 && (
        <section>
          <h2 className="section-title">
            Comparar sessões <small>Compare testes com a mesma carga, programa e configuração.</small>
          </h2>
          <div className="compare">
            {(['a', 'b'] as const).map((slot, i) => (
              <select
                key={slot}
                className="select"
                aria-label={`Sessão ${i + 1}`}
                value={compare[slot]}
                onChange={(event) => setCompare((c) => ({ ...c, [slot]: event.target.value }))}
              >
                <option value="">Sessão {i + 1}</option>
                {sessions.sessions.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}, {formatDate(s.startedAt)}
                  </option>
                ))}
              </select>
            ))}
          </div>
          <Comparison a={sessions.sessions.find((s) => s.id === compare.a)} b={sessions.sessions.find((s) => s.id === compare.b)} />
        </section>
      )}
    </div>
  );
}

function SessionRow({
  session,
  expanded,
  onToggle,
  onDelete,
}: {
  session: TestSession;
  expanded: boolean;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const stats = useMemo(() => sessionMetrics(session), [session]);
  const [motor, setMotor] = useState<string>(stats.motors[0]?.name ?? '');
  const selectedMotor = stats.motors.some((m) => m.name === motor) ? motor : stats.motors[0]?.name;

  return (
    <li className={`session${expanded ? ' session--open' : ''}`}>
      <div className="session__row">
        <button type="button" className="session__toggle" aria-expanded={expanded} onClick={onToggle}>
          {expanded ? <ChevronDown /> : <ChevronRight />}
          <span className="session__title">
            <strong>{session.label}</strong>
            <small>
              {session.robotName}, {formatDateTime(session.startedAt)}
              {session.source === 'simulator' ? ', simulador' : ''}
            </small>
          </span>
        </button>
        <span className="session__stat tabular" title="Duração">
          {formatDuration(stats.durationMs)}
        </span>
        <span className="session__stat tabular" title="Bateria média">
          {formatNumber(stats.voltageAvg, 2)} V
        </span>
        <span className="session__stat">
          {stats.alerts.length ? (
            <span className="pill pill--warn">{stats.alerts.length} com alerta</span>
          ) : (
            <span className="pill">sem alertas</span>
          )}
        </span>
        <span className="session__actions">
          <button type="button" className="icon-btn icon-btn--sm" aria-label="Exportar CSV" title="Exportar CSV" onClick={() => exportSessionCSV(session)}>
            <Download />
          </button>
          <button type="button" className="icon-btn icon-btn--sm" aria-label="Excluir sessão" title="Excluir sessão" onClick={onDelete}>
            <Trash2 />
          </button>
        </span>
      </div>
      {expanded && (
        <div className="session__detail">
          {stats.alerts.length > 0 && (
            <div className="callout callout--warn">
              Possíveis anomalias durante a sessão em: <strong>{stats.alerts.join(', ')}</strong>.
            </div>
          )}
          {stats.motors.length > 0 && (
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Motor</th>
                  <th scope="col">RPM médio (abs.)</th>
                  <th scope="col">Pico de RPM</th>
                  <th scope="col">Potência média (abs.)</th>
                </tr>
              </thead>
              <tbody>
                {stats.motors.map((m) => (
                  <tr key={m.name}>
                    <th scope="row">{m.name}</th>
                    <td>{formatNumber(m.avgRpm, 1)}</td>
                    <td>{formatNumber(m.peakRpm, 1)}</td>
                    <td>{formatNumber(m.avgPower, 2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="session__charts">
            <div>
              <h3 className="chart-title">Tensão da bateria (V)</h3>
              <SessionChart session={session} metric="voltage" />
            </div>
            {selectedMotor && (
              <div>
                <h3 className="chart-title">
                  Rotação (RPM)
                  <select className="select select--inline" aria-label="Motor do gráfico" value={selectedMotor} onChange={(event) => setMotor(event.target.value)}>
                    {stats.motors.map((m) => (
                      <option key={m.name} value={m.name}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </h3>
                <SessionChart session={session} metric="rpm" motorName={selectedMotor} />
              </div>
            )}
          </div>
          <p className="subtle small">Os gráficos mostram medições recebidas; não comprovam defeitos.</p>
        </div>
      )}
    </li>
  );
}

function Comparison({ a, b }: { a?: TestSession; b?: TestSession }) {
  if (!a || !b || a.id === b.id) return <p className="subtle small">Escolha duas sessões diferentes.</p>;
  const ma = sessionMetrics(a);
  const mb = sessionMetrics(b);
  const names = [...new Set([...ma.motors.map((m) => m.name), ...mb.motors.map((m) => m.name)])];
  const delta = (x: number | null | undefined, y: number | null | undefined, digits: number) => {
    if (x === null || x === undefined || y === null || y === undefined) return '—';
    const d = y - x;
    return `${d > 0 ? '+' : ''}${formatNumber(d, digits)}`;
  };
  return (
    <table className="table compare__table">
      <thead>
        <tr>
          <th scope="col">Medida</th>
          <th scope="col">{a.label}</th>
          <th scope="col">{b.label}</th>
          <th scope="col">Variação</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">Bateria média (V)</th>
          <td>{formatNumber(ma.voltageAvg, 2)}</td>
          <td>{formatNumber(mb.voltageAvg, 2)}</td>
          <td>{delta(ma.voltageAvg, mb.voltageAvg, 2)}</td>
        </tr>
        {names.map((name) => {
          const am = ma.motors.find((m) => m.name === name);
          const bm = mb.motors.find((m) => m.name === name);
          return (
            <tr key={name}>
              <th scope="row">{name}: RPM médio</th>
              <td>{formatNumber(am?.avgRpm, 1)}</td>
              <td>{formatNumber(bm?.avgRpm, 1)}</td>
              <td>{delta(am?.avgRpm, bm?.avgRpm, 1)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
