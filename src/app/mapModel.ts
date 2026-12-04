import type { Edge, Node } from '@xyflow/react';
import type { LiveMotor, LiveServo } from '../services/hubTelemetry';
import type { SimulatorTarget } from '../services/telemetrySimulator';
import { isActuatorNode, isHubNode } from '../utils/mapLayout';
import type { DiagnosticAlert } from '../utils/motorDiagnostics';
import { dueLabel, dueState, isNoteNode, noteData } from '../utils/notes';
import { portCode, type NodeMark } from '../utils/portAdvisor';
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
  /** Conflitos e alertas de porta por componente (área Portas). */
  marks?: Map<string, NodeMark>;
  /** Notas abertas por componente. */
  noteCounts?: Map<string, number>;
  /** Hoje (AAAA-MM-DD), para o prazo das notas. */
  today?: string;
};

/** "frontLeft · M0" ou o nome do hub, para a nota mostrar a que se refere. */
function targetLabel(nodes: Node[], targetId: string | undefined): string | null {
  if (!targetId) return null;
  const target = nodes.find((node) => node.id === targetId);
  if (!target) return 'Componente removido';
  if (isHubNode(target)) return String(target.data.name ?? 'Hub');
  const name = String(target.data.name ?? '') || String(target.data.configName ?? '');
  return `${name} · ${portCode(target.type === 'servo' ? 'servo' : 'motor', Number(target.data.port ?? 0))}`;
}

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
          portMark: ctx.marks?.get(node.id) ?? null,
          openNotes: ctx.noteCounts?.get(node.id) ?? 0,
        },
      };
    }
    if (isNoteNode(node)) {
      const data = noteData(node);
      const today = ctx.today ?? '';
      return {
        ...node,
        selected: node.id === ctx.selectedId,
        data: {
          ...node.data,
          targetLabel: targetLabel(nodes, data.targetId),
          dueState: today ? dueState(data, today) : 'none',
          dueText: today ? dueLabel(data, today) : '',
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
    const portMarks: Record<string, NodeMark['level']> = {};
    for (const child of children) {
      const state = states.get(child.id);
      const key = `${child.type}-${Number(child.data.port)}`;
      ports[key] = state && state !== 'offline' ? state : 'occupied';
      const mark = ctx.marks?.get(child.id);
      if (mark) portMarks[key] = mark.level;
    }
    return {
      ...node,
      selected: node.id === ctx.selectedId,
      data: {
        ...node.data,
        hubId: node.id,
        ports,
        portMarks,
        hubMark: ctx.marks?.get(node.id)?.level ?? null,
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
