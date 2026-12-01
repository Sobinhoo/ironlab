import { useMemo, useState } from 'react';
import type { Node } from '@xyflow/react';
import { Activity, BatteryWarning, Cog, Crosshair, PlugZap, RotateCw, Settings2, TriangleAlert, Zap } from 'lucide-react';
import { buildLiveIndex, keyOf, resolveLive } from '../../app/mapModel';
import { STATUS_LABEL, STATUS_TONE, type TelemetrySource } from '../../app/types';
import type { Telemetry } from '../../app/useTelemetry';
import { batteryLevel } from '../../app/usePreferences';
import { formatAge, formatNumber, pluralize } from '../../lib/format';
import { isActuatorNode } from '../../utils/mapLayout';
import type { DiagnosticSettings } from '../../utils/motorDiagnostics';
import { EmptyState, LevelBar, PowerBar, Sparkline } from '../ui/primitives';

type Props = {
  telemetry: Telemetry;
  nodes: Node[];
  source: TelemetrySource;
  hubAddress: string;
  batteryWarning: number;
  batteryCritical: number;
  diagnosticSettings: DiagnosticSettings;
  now: number;
  onConnect: () => void;
  onDisconnect: () => void;
  onOpenComponent: (nodeId: string) => void;
  onAddFromReading: (kind: 'motor' | 'servo', name: string, port: number) => void;
  onEditRules: () => void;
};

export default function TelemetryView(props: Props) {
  const { telemetry, nodes, now } = props;
  const connected = telemetry.status === 'connected';
  const index = useMemo(() => buildLiveIndex(telemetry.motors, telemetry.servos), [telemetry.motors, telemetry.servos]);
  const actuators = useMemo(() => nodes.filter(isActuatorNode), [nodes]);
  const motorNodes = actuators.filter((n) => n.type === 'motor');
  const servoNodes = actuators.filter((n) => n.type === 'servo');
  const alerts = Object.values(telemetry.diagnostics).filter((a) => a.active).length;
  const level = batteryLevel(connected ? telemetry.voltage : null, props.batteryWarning, props.batteryCritical);

  // Leituras que chegam do robô mas não existem no mapa (erro comum de configuração).
  const mappedNames = useMemo(
    () => new Set(actuators.map((n) => `${n.type}:${keyOf(String(n.data.configName ?? ''))}`)),
    [actuators]
  );
  const unmapped = [
    ...telemetry.motors.filter((m) => !mappedNames.has(`motor:${keyOf(m.name)}`)).map((m) => ({ kind: 'motor' as const, name: m.name, port: m.port })),
    ...telemetry.servos.filter((s) => !mappedNames.has(`servo:${keyOf(s.name)}`)).map((s) => ({ kind: 'servo' as const, name: s.name, port: s.port })),
  ];

  const [compareA, setCompareA] = useState('');
  const [compareB, setCompareB] = useState('');
  const a = telemetry.motors.find((m) => m.name === compareA);
  const b = telemetry.motors.find((m) => m.name === compareB);

  return (
    <div className="view">
      <header className="view__header">
        <div>
          <h1 className="view__title">Telemetria</h1>
          <p className="view__lead">
            <span className={`pill pill--${STATUS_TONE[telemetry.status]}`}>{STATUS_LABEL[telemetry.status]}</span>{' '}
            {props.source === 'simulator' ? 'Fonte: simulador (dados sintéticos).' : `Fonte: Control Hub em ${props.hubAddress}.`}
          </p>
        </div>
        <div className="view__actions">
          <button type="button" className="btn" onClick={props.onEditRules}>
            <Settings2 /> Regras de diagnóstico
          </button>
          {telemetry.enabled ? (
            <button type="button" className="btn" onClick={props.onDisconnect}>
              Desconectar
            </button>
          ) : (
            <button type="button" className="btn btn--primary" onClick={props.onConnect}>
              <PlugZap /> Conectar
            </button>
          )}
        </div>
      </header>

      {telemetry.message && telemetry.status !== 'connected' && (
        <div className={`callout ${telemetry.status === 'reconnecting' || telemetry.status === 'error' ? 'callout--danger' : 'callout--warn'}`}>
          <TriangleAlert />
          <span>{telemetry.message}</span>
        </div>
      )}

      <section className="instrument-row" aria-label="Resumo">
        <div className={`instrument instrument--battery is-${level}`}>
          <div className="instrument__head">
            <Zap aria-hidden="true" /> Bateria
            {level === 'critical' && <span className="pill pill--danger">Crítica</span>}
            {level === 'warning' && <span className="pill pill--warn">Baixa</span>}
          </div>
          <div className="readout readout--lg">
            <span className="readout__value">
              {formatNumber(connected ? telemetry.voltage : null, 2)}
              <span className="readout__unit">V</span>
            </span>
          </div>
          <Sparkline values={telemetry.voltageHistory.map((p) => p.value)} height={34} tone={level === 'good' ? 'accent' : 'warn'} label="Tensão recente da bateria" />
          <small className="subtle">
            Aviso abaixo de {formatNumber(props.batteryWarning, 1)} V, crítico abaixo de {formatNumber(props.batteryCritical, 1)} V.
            Tensão instantânea não é carga.
          </small>
        </div>
        <div className="instrument">
          <div className="instrument__head">
            <Activity aria-hidden="true" /> Enlace
          </div>
          <dl className="data-list data-list--compact">
            <dt>Tempo de resposta</dt>
            <dd>{telemetry.latencyMs === null ? '—' : `${telemetry.latencyMs} ms`}</dd>
            <dt>Frequência</dt>
            <dd>{telemetry.profile === 'lab' ? '4 leituras/s (lab)' : telemetry.profile === 'light' ? '1 leitura/s (leve)' : '—'}</dd>
            <dt>Última leitura</dt>
            <dd>{telemetry.updatedAt ? `há ${formatAge(Math.max(0, now - telemetry.updatedAt))}` : '—'}</dd>
          </dl>
        </div>
        <div className={`instrument${alerts ? ' is-warning' : ''}`}>
          <div className="instrument__head">
            <BatteryWarning aria-hidden="true" /> Diagnóstico
          </div>
          <div className="readout readout--lg">
            <span className="readout__value">
              {alerts}
              <span className="readout__unit">{alerts === 1 ? 'alerta ativo' : 'alertas ativos'}</span>
            </span>
          </div>
          <small className="subtle">
            Potência ≥ {formatNumber(props.diagnosticSettings.minPower, 2)} com RPM ≤ {formatNumber(props.diagnosticSettings.maxRpm, 0)} por{' '}
            {formatNumber(props.diagnosticSettings.durationMs / 1000, 1)} s.
          </small>
        </div>
      </section>

      <section>
        <h2 className="section-title">
          Motores <small>{pluralize(motorNodes.length, 'no mapa', 'no mapa')}, {pluralize(telemetry.motors.length, 'transmitindo', 'transmitindo')}</small>
        </h2>
        {motorNodes.length === 0 ? (
          <EmptyState icon={<Cog />} title="Nenhum motor no mapa">
            Cadastre motores nas portas do hub ou importe a configuração do Robot Controller.
          </EmptyState>
        ) : (
          <div className="tile-grid">
            {motorNodes.map((node) => {
              const live = resolveLive(node, connected, index);
              const motor = live.motor;
              const alert = motor ? telemetry.diagnostics[keyOf(motor.name)] : undefined;
              const history = motor ? telemetry.history[keyOf(motor.name)] ?? [] : [];
              return (
                <article key={node.id} className={`tile${alert?.active ? ' tile--alert' : ''}${live.state === 'live' ? ' tile--live' : ''}`}>
                  <header className="tile__head">
                    <div>
                      <strong>{String(node.data.name ?? 'Motor')}</strong>
                      <small>{String(node.data.configName ?? '') || 'Sem nome FTC'}</small>
                    </div>
                    <span className="port-chip">M{Number(node.data.port ?? 0)}</span>
                  </header>
                  <div className="tile__readout">
                    <div className="readout">
                      <span className="readout__value">
                        {formatNumber(motor?.rpm, 0)}
                        <span className="readout__unit">rpm</span>
                      </span>
                    </div>
                    <span className="tile__power tabular">{motor?.power === undefined ? '' : formatNumber(motor.power, 2)}</span>
                  </div>
                  <PowerBar value={motor?.power} label="Potência comandada" />
                  <Sparkline values={history.map((p) => p.rpm)} height={30} symmetric label="RPM recente" tone={alert?.active ? 'warn' : 'accent'} />
                  <footer className="tile__foot">
                    <span className={`tile__state tile__state--${alert?.active ? 'alert' : live.state}`}>
                      {alert?.active
                        ? 'Possível travamento'
                        : live.state === 'live'
                          ? `${formatNumber(motor?.ticks, 0)} ticks`
                          : live.state === 'offline'
                            ? 'Sem conexão'
                            : live.state === 'unnamed'
                              ? 'Defina o nome FTC'
                              : live.state === 'duplicate'
                                ? 'Nome FTC duplicado'
                                : 'Sem leitura'}
                    </span>
                    <button type="button" className="icon-btn icon-btn--sm" aria-label={`Mostrar ${String(node.data.name)} no mapa`} title="Mostrar no mapa" onClick={() => props.onOpenComponent(node.id)}>
                      <Crosshair />
                    </button>
                  </footer>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {servoNodes.length > 0 && (
        <section>
          <h2 className="section-title">
            Servos <small>{pluralize(servoNodes.length, 'no mapa', 'no mapa')}, {pluralize(telemetry.servos.length, 'transmitindo', 'transmitindo')}</small>
          </h2>
          <ul className="row-list">
            {servoNodes.map((node) => {
              const live = resolveLive(node, connected, index);
              const servo = live.servo;
              const standard = servo?.type !== 'continuous';
              return (
                <li key={node.id} className="row-list__item">
                  <RotateCw className="row-list__icon" aria-hidden="true" />
                  <span className="port-chip">S{Number(node.data.port ?? 0)}</span>
                  <span className="row-list__name">
                    <strong>{String(node.data.name ?? 'Servo')}</strong>
                    <small>{String(node.data.configName ?? '') || 'Sem nome FTC'}</small>
                  </span>
                  <span className="row-list__meter">
                    {servo ? (
                      standard ? <LevelBar value={servo.position} label="Posição" /> : <PowerBar value={servo.power} label="Potência" />
                    ) : (
                      <span className="subtle small">{live.state === 'offline' ? 'Sem conexão' : 'Sem leitura'}</span>
                    )}
                  </span>
                  <span className="row-list__value tabular">
                    {servo ? formatNumber(standard ? servo.position : servo.power, 2) : '—'}
                  </span>
                  <button type="button" className="icon-btn icon-btn--sm" aria-label={`Mostrar ${String(node.data.name)} no mapa`} title="Mostrar no mapa" onClick={() => props.onOpenComponent(node.id)}>
                    <Crosshair />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {connected && unmapped.length > 0 && (
        <section>
          <h2 className="section-title">
            Leituras fora do mapa <small>O robô envia estes nomes, mas nenhum componente do mapa os usa.</small>
          </h2>
          <ul className="row-list">
            {unmapped.map((item) => (
              <li key={`${item.kind}-${item.name}`} className="row-list__item">
                {item.kind === 'motor' ? <Cog className="row-list__icon" aria-hidden="true" /> : <RotateCw className="row-list__icon" aria-hidden="true" />}
                <span className="port-chip">
                  {item.kind === 'motor' ? 'M' : 'S'}
                  {item.port}
                </span>
                <span className="row-list__name">
                  <strong>{item.name}</strong>
                  <small>{item.kind === 'motor' ? 'Motor' : 'Servo'} sem componente correspondente</small>
                </span>
                <button type="button" className="btn btn--sm" onClick={() => props.onAddFromReading(item.kind, item.name, item.port)}>
                  Usar em um componente
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {telemetry.motors.length >= 2 && (
        <section>
          <h2 className="section-title">
            Comparação rápida <small>Diferenças não indicam defeito por si só: confira modelo, redução, carga e comando.</small>
          </h2>
          <div className="compare">
            <select className="select" aria-label="Primeiro motor" value={compareA} onChange={(event) => setCompareA(event.target.value)}>
              <option value="">Primeiro motor</option>
              {telemetry.motors.map((m) => (
                <option key={m.name} value={m.name}>
                  {m.name} (M{m.port})
                </option>
              ))}
            </select>
            <select className="select" aria-label="Segundo motor" value={compareB} onChange={(event) => setCompareB(event.target.value)}>
              <option value="">Segundo motor</option>
              {telemetry.motors.map((m) => (
                <option key={m.name} value={m.name}>
                  {m.name} (M{m.port})
                </option>
              ))}
            </select>
          </div>
          {a && b && a.name !== b.name ? (
            <table className="table compare__table">
              <thead>
                <tr>
                  <th scope="col">Medida</th>
                  <th scope="col">{a.name}</th>
                  <th scope="col">{b.name}</th>
                  <th scope="col">Diferença</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">RPM</th>
                  <td>{formatNumber(a.rpm, 1)}</td>
                  <td>{formatNumber(b.rpm, 1)}</td>
                  <td>{formatNumber(Math.abs(a.rpm - b.rpm), 1)}</td>
                </tr>
                <tr>
                  <th scope="row">Potência</th>
                  <td>{formatNumber(a.power, 2)}</td>
                  <td>{formatNumber(b.power, 2)}</td>
                  <td>{a.power !== undefined && b.power !== undefined ? formatNumber(Math.abs(a.power - b.power), 2) : '—'}</td>
                </tr>
              </tbody>
            </table>
          ) : (
            <p className="subtle small">Escolha dois motores diferentes.</p>
          )}
        </section>
      )}
    </div>
  );
}
