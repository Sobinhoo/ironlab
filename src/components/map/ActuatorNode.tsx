import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Cog, OctagonAlert, RotateCw, StickyNote, TriangleAlert, Wrench } from 'lucide-react';
import type { ActuatorLiveState } from '../../app/types';
import { formatModel, formatNumber } from '../../lib/format';
import type { LiveMotor, LiveServo } from '../../services/hubTelemetry';
import type { NodeMark } from '../../utils/portAdvisor';
import { LevelBar, PowerBar } from '../ui/primitives';

type ActuatorData = {
  name?: string;
  configName?: string;
  model?: string;
  port?: number;
  liveState?: ActuatorLiveState;
  liveMotor?: LiveMotor | null;
  liveServo?: LiveServo | null;
  alert?: boolean;
  pendingIssues?: number;
  pendingMaintenance?: number;
  portMark?: NodeMark | null;
  openNotes?: number;
};

const STATE_TEXT: Record<ActuatorLiveState, string> = {
  live: 'Ao vivo',
  missing: 'Sem leitura',
  unnamed: 'Sem nome FTC',
  duplicate: 'Nome FTC duplicado',
  offline: 'Desconectado',
};

function LiveLine({ data, kind }: { data: ActuatorData; kind: 'motor' | 'servo' }) {
  const state = data.liveState ?? 'offline';
  if (state === 'live' && kind === 'motor' && data.liveMotor) {
    return (
      <div className="node-card__live">
        <span className="node-card__value">
          {formatNumber(data.liveMotor.rpm, 0)}
          <small>rpm</small>
        </span>
        <PowerBar value={data.liveMotor.power} label={`Potência de ${data.name ?? 'motor'}`} />
      </div>
    );
  }
  if (state === 'live' && kind === 'servo' && data.liveServo) {
    const servo = data.liveServo;
    return (
      <div className="node-card__live">
        <span className="node-card__value">
          {servo.type === 'standard' ? formatNumber(servo.position, 2) : formatNumber(servo.power, 2)}
          <small>{servo.type === 'standard' ? 'posição' : 'potência'}</small>
        </span>
        {servo.type === 'standard' ? (
          <LevelBar value={servo.position} label={`Posição de ${data.name ?? 'servo'}`} />
        ) : (
          <PowerBar value={servo.power} label={`Potência de ${data.name ?? 'servo'}`} />
        )}
      </div>
    );
  }
  return <span className={`node-card__state node-card__state--${state}`}>{STATE_TEXT[state]}</span>;
}

function ActuatorCard({ data, selected, kind }: { data: ActuatorData; selected: boolean; kind: 'motor' | 'servo' }) {
  const issues = data.pendingIssues ?? 0;
  const maintenance = data.pendingMaintenance ?? 0;
  const notes = data.openNotes ?? 0;
  const mark = data.portMark ?? null;
  const state = data.liveState ?? 'offline';
  const code = `${kind === 'motor' ? 'M' : 'S'}${data.port ?? 0}`;
  const configName = String(data.configName ?? '').trim();
  // Se o nome já é o nome FTC (configuração importada), a 2ª linha mostra o modelo.
  const sameAsName = configName !== '' && configName === String(data.name ?? '').trim();
  const subtitle = !configName ? 'Sem nome FTC' : sameAsName && data.model ? formatModel(data.model, kind) : configName;
  return (
    <div
      className={[
        'node-card',
        `node-card--${kind}`,
        `is-${state}`,
        data.alert ? 'is-alert' : '',
        mark ? `has-mark-${mark.level}` : '',
        selected ? 'is-selected' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <Handle
        type="target"
        position={kind === 'motor' ? Position.Right : Position.Top}
        className="node-card__handle"
        isConnectable={false}
      />
      <div className="node-card__head">
        <span className="node-card__glyph" aria-hidden="true">
          {kind === 'motor' ? <Cog /> : <RotateCw />}
        </span>
        <div className="node-card__title">
          <strong title={data.name}>{data.name || (kind === 'motor' ? 'Motor' : 'Servo')}</strong>
          <small className={configName ? '' : 'text-warn'} title={configName ? `Nome FTC: ${configName}` : undefined}>
            {subtitle}
          </small>
        </div>
        <span className="port-chip">{code}</span>
      </div>
      {mark && (
        <span
          className={`node-card__mark node-card__mark--${mark.level}`}
          title={mark.titles.join('\n')}
          aria-label={`${mark.level === 'error' ? 'Conflito' : 'Atenção'}: ${mark.titles.join('; ')}`}
        >
          <OctagonAlert aria-hidden="true" />
        </span>
      )}
      <div className="node-card__foot">
        {data.alert ? (
          <span className="node-card__state node-card__state--alert">
            <TriangleAlert aria-hidden="true" /> Possível travamento
          </span>
        ) : (
          <LiveLine data={data} kind={kind} />
        )}
        {(issues > 0 || maintenance > 0 || notes > 0) && (
          <span className="node-card__badges">
            {notes > 0 && (
              <span className="pill pill--note" title={`${notes} ${notes === 1 ? 'nota aberta' : 'notas abertas'}`}>
                <StickyNote aria-hidden="true" />
                {notes}
              </span>
            )}
            {issues > 0 && (
              <span className="pill pill--danger" title={`${issues} ocorrência(s) aberta(s)`}>
                <TriangleAlert aria-hidden="true" />
                {issues}
              </span>
            )}
            {maintenance > 0 && (
              <span className="pill pill--warn" title={`${maintenance} intervenção(ões) pendente(s)`}>
                <Wrench aria-hidden="true" />
                {maintenance}
              </span>
            )}
          </span>
        )}
      </div>
    </div>
  );
}

export const MotorNode = memo(function MotorNode({ data, selected }: NodeProps) {
  return <ActuatorCard data={data as ActuatorData} selected={Boolean(selected)} kind="motor" />;
});

export const ServoNode = memo(function ServoNode({ data, selected }: NodeProps) {
  return <ActuatorCard data={data as ActuatorData} selected={Boolean(selected)} kind="servo" />;
});
