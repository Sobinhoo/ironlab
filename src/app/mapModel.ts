import type { Edge, Node } from '@xyflow/react';
import type { LiveMotor, LiveServo } from '../services/hubTelemetry';
import type { SimulatorTarget } from '../services/telemetrySimulator';
import { isActuatorNode, isHubNode } from '../utils/mapLayout';
import type { DiagnosticAlert } from '../utils/motorDiagnostics';
import type { ActuatorHistory } from '../utils/projectStorage';
import type { ActuatorLiveState, ComponentType } from './types';

export type LiveIndex = {
  motors: Map<string, LiveMotor[]>;
  servos: Map<string, LiveServo[]>;
};

export const keyOf = (name: string) => name.trim().toLowerCase();

export function buildLiveIndex(motors: LiveMotor[], servos: LiveServo[]): LiveIndex {
  const index: LiveIndex = { motors: new Map(), servos: new Map() };
  for (const motor of motors) {
    const key = keyOf(motor.name);
    index.motors.set(key, [...(index.motors.get(key) ?? []), motor]);
  }
  for (const servo of servos) {
    const key = keyOf(servo.name);
    index.servos.set(key, [...(index.servos.get(key) ?? []), servo]);
  }
  return index;
}

export type ActuatorLive = {
  state: ActuatorLiveState;
  motor?: LiveMotor;
  servo?: LiveServo;
};

/**
 * Associa pelo nome da configuração FTC, nunca só pela porta: dois hubs podem
 * ter um motor na mesma porta.
 */
export function resolveLive(node: Node, connected: boolean, index: LiveIndex): ActuatorLive {
  if (!connected) return { state: 'offline' };
  const name = keyOf(String(node.data.configName ?? ''));
  if (!name) return { state: 'unnamed' };
  if (node.type === 'motor') {
    const matches = index.motors.get(name) ?? [];
    if (matches.length > 1) return { state: 'duplicate' };
    return matches.length === 1 ? { state: 'live', motor: matches[0] } : { state: 'missing' };
  }
  const matches = index.servos.get(name) ?? [];
  if (matches.length > 1) return { state: 'duplicate' };
  return matches.length === 1 ? { state: 'live', servo: matches[0] } : { state: 'missing' };
}

export function pendingCounts(history: ActuatorHistory | undefined) {
  const records = history?.maintenance ?? [];
  return {
    issues: records.filter((r) => r.type === 'problem' && r.status !== 'resolved').length,
    maintenance: records.filter((r) => r.type !== 'problem' && r.status !== 'resolved').length,
  };
}

type DecorateContext = {
  connected: boolean;
  index: LiveIndex;
  diagnostics: Record<string, DiagnosticAlert>;
  actuators: Record<string, ActuatorHistory>;
  onPortClick: (hubId: string, type: ComponentType, port: number) => void;
  /** Seleção do app: única fonte para o destaque visual. */
  selectedId: string | null;
};

/** Acrescenta dados derivados (ao vivo, pendências, portas). Nunca é salvo. */
export function decorateNodes(nodes: Node[], ctx: DecorateContext): { nodes: Node[]; states: Map<string, ActuatorLiveState> } {
  const states = new Map<string, ActuatorLiveState>();
  const decorated = nodes.map((node) => {
    if (isActuatorNode(node)) {
      const live = resolveLive(node, ctx.connected, ctx.index);
      states.set(node.id, live.state);
      const actuatorId = typeof node.data.actuatorId === 'string' ? node.data.actuatorId : '';
      const pending = pendingCounts(ctx.actuators[actuatorId]);
      const alert = live.motor ? Boolean(ctx.diagnostics[keyOf(live.motor.name)]?.active) : false;
      return {
        ...node,
        selected: node.id === ctx.selectedId,
        data: {
          ...node.data,
          liveState: live.state,
          liveMotor: live.motor ?? null,
          liveServo: live.servo ?? null,
          alert,
          pendingIssues: pending.issues,
          pendingMaintenance: pending.maintenance,
        },
      };
    }
    return node;
  });

  // Segunda passada: os hubs sabem quais portas estão ocupadas e em que estado.
  const final = decorated.map((node) => {
    if (!isHubNode(node)) return node;
    const children = decorated.filter((child) => isActuatorNode(child) && child.data.hubId === node.id);
    const ports: Record<string, ActuatorLiveState | 'occupied'> = {};
    for (const child of children) {
      const state = states.get(child.id);
      ports[`${child.type}-${Number(child.data.port)}`] = state && state !== 'offline' ? state : 'occupied';
    }
    return {
      ...node,
      selected: node.id === ctx.selectedId,
      data: {
        ...node.data,
        hubId: node.id,
        ports,
        onPortClick: (type: ComponentType, port: number) => ctx.onPortClick(node.id, type, port),
      },
    };
  });
  return { nodes: final, states };
}

export function decorateEdges(edges: Edge[], states: Map<string, ActuatorLiveState>): Edge[] {
  return edges.map((edge) => {
    const state = states.get(edge.target);
    const servo = String(edge.sourceHandle ?? '').startsWith('servo');
    const tone =
      state === 'live' ? 'cable--live' : state === 'missing' || state === 'duplicate' || state === 'unnamed' ? 'cable--missing' : '';
    return {
      ...edge,
      animated: state === 'live',
      className: ['cable', servo ? 'cable--servo' : 'cable--motor', tone].filter(Boolean).join(' '),
    };
  });
}

export function simulatorTargetsFrom(nodes: Node[]): SimulatorTarget[] {
  return nodes.filter(isActuatorNode).map((node) => ({
    kind: node.type === 'servo' ? 'servo' : 'motor',
    name: String(node.data.configName ?? ''),
    port: Number(node.data.port ?? 0),
    model: typeof node.data.model === 'string' ? node.data.model : undefined,
  }));
}
