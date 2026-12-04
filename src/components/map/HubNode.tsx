import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import { Check, OctagonAlert, Plus } from 'lucide-react';
import type { ActuatorLiveState, ComponentType } from '../../app/types';

type PortSpot = { port: number; left: string; top: string };

type HubLayout = {
  image: string;
  alt: string;
  motors: PortSpot[];
  servos: PortSpot[];
};

/** Posições medidas sobre as fotos REV (percentual da imagem). */
const CONTROL_HUB: HubLayout = {
  image: '/control-hub.png',
  alt: 'REV Control Hub',
  motors: [
    { port: 0, left: '4.5%', top: '35%' },
    { port: 1, left: '4.5%', top: '48%' },
    { port: 2, left: '4.5%', top: '62%' },
    { port: 3, left: '4.5%', top: '75%' },
  ],
  servos: [0, 1, 2, 3, 4, 5].map((port) => ({ port, left: `${23 + port * 7}%`, top: '91%' })),
};

const EXPANSION_HUB: HubLayout = {
  image: '/expansion-hub.png',
  alt: 'REV Expansion Hub',
  motors: [
    { port: 0, left: '4%', top: '40%' },
    { port: 1, left: '4%', top: '49%' },
    { port: 2, left: '4%', top: '58%' },
    { port: 3, left: '4%', top: '67%' },
  ],
  servos: [0, 1, 2, 3, 4, 5].map((port) => ({ port, left: `${25 + port * 8}%`, top: '91%' })),
};

type HubData = {
  name?: string;
  moduleAddress?: number;
  ports?: Record<string, ActuatorLiveState | 'occupied'>;
  /** Conflito ou alerta no componente da porta (área Portas). */
  portMarks?: Record<string, 'error' | 'warning' | 'tip'>;
  hubMark?: 'error' | 'warning' | 'tip' | null;
  onPortClick?: (type: ComponentType, port: number) => void;
};

const STATE_LABEL: Record<ActuatorLiveState | 'occupied', string> = {
  occupied: 'ocupada',
  offline: 'ocupada',
  live: 'ao vivo',
  missing: 'sem leitura',
  unnamed: 'sem nome FTC',
  duplicate: 'nome FTC duplicado',
};

function HubNodeView({ data, selected, layout }: { data: HubData; selected: boolean; layout: HubLayout }) {
  const ports = data.ports ?? {};
  const marks = data.portMarks ?? {};

  function renderPort(type: ComponentType, spot: PortSpot) {
    const key = `${type}-${spot.port}`;
    const state = ports[key];
    const mark = marks[key];
    const code = `${type === 'motor' ? 'M' : 'S'}${spot.port}`;
    const label = state
      ? `${code}: ${STATE_LABEL[state]}${mark === 'error' ? ', com conflito' : mark === 'warning' ? ', com alerta' : ''}. Abrir componente`
      : `${code}: livre. Adicionar ${type === 'motor' ? 'motor' : 'servo'}`;
    return (
      <div
        key={key}
        className={`hub-port hub-port--${type}${state ? ` hub-port--${state}` : ''}${mark ? ` hub-port--mark-${mark}` : ''}`}
        style={{ left: spot.left, top: spot.top }}
      >
        <button
          type="button"
          className="hub-port__button nodrag nopan"
          aria-label={label}
          title={label}
          onMouseDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.stopPropagation();
            data.onPortClick?.(type, spot.port);
          }}
        >
          {state ? <Check aria-hidden="true" /> : <Plus aria-hidden="true" />}
        </button>
        <Handle
          type="source"
          position={type === 'servo' ? Position.Bottom : Position.Left}
          id={key}
          className="hub-port__handle"
          isConnectable={false}
        />
      </div>
    );
  }

  return (
    <div className={`hub${selected ? ' is-selected' : ''}`}>
      <div className="hub__label">
        <strong>{data.name ?? 'Hub'}</strong>
        {typeof data.moduleAddress === 'number' && <span>Endereço {data.moduleAddress}</span>}
        {data.hubMark === 'error' && (
          <span className="hub__mark" title="Conflito neste hub: veja a área Portas">
            <OctagonAlert aria-hidden="true" /> Conflito
          </span>
        )}
      </div>
      <img src={layout.image} alt={layout.alt} className="hub__image" draggable={false} />
      {layout.motors.map((spot) => renderPort('motor', spot))}
      {layout.servos.map((spot) => renderPort('servo', spot))}
    </div>
  );
}

export const ControlHubNode = memo(function ControlHubNode({ data, selected }: NodeProps) {
  return <HubNodeView data={data as HubData} selected={Boolean(selected)} layout={CONTROL_HUB} />;
});

export const ExpansionHubNode = memo(function ExpansionHubNode({ data, selected }: NodeProps) {
  return <HubNodeView data={data as HubData} selected={Boolean(selected)} layout={EXPANSION_HUB} />;
});
