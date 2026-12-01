import type { Node } from '@xyflow/react';

/**
 * Geometria do mapa elétrico. Os hubs são renderizados com 520 px de largura
 * (imagem REV 394×284 → ~375 px de altura). Motores ficam à esquerda, ao lado
 * das portas M0–M3; servos ficam abaixo, numa grade 3×2 que não se sobrepõe.
 */
export const HUB_WIDTH = 520;
export const HUB_HEIGHT = 375;
export const HUB_SPACING = 860;
export const CARD_WIDTH = 228;
export const CARD_HEIGHT = 84;

const ORIGIN = { x: 500, y: 180 };
const MOTOR_OFFSET_X = -290;
const MOTOR_STEP_Y = 98;
const SERVO_OFFSET_X = -90;
const SERVO_OFFSET_Y = 412;
const SERVO_STEP_X = CARD_WIDTH + 8;
const SERVO_STEP_Y = CARD_HEIGHT + 12;

export type XY = { x: number; y: number };

export function hubPosition(index: number): XY {
  return { x: ORIGIN.x + index * HUB_SPACING, y: ORIGIN.y };
}

export function componentPosition(hub: XY, type: 'motor' | 'servo', port: number): XY {
  if (type === 'motor') {
    return { x: hub.x + MOTOR_OFFSET_X, y: hub.y + 18 + port * MOTOR_STEP_Y };
  }
  return {
    x: hub.x + SERVO_OFFSET_X + (port % 3) * SERVO_STEP_X,
    y: hub.y + SERVO_OFFSET_Y + Math.floor(port / 3) * SERVO_STEP_Y,
  };
}

export function isHubNode(node: Node): boolean {
  return node.type === 'controlHub' || node.type === 'expansionHub';
}

export function isActuatorNode(node: Node): boolean {
  return node.type === 'motor' || node.type === 'servo';
}

/** Ordem estável: Control Hub primeiro, depois Expansion Hubs pelo nome. */
export function orderedHubs(nodes: Node[]): Node[] {
  return nodes
    .filter(isHubNode)
    .sort((a, b) => {
      if (a.type !== b.type) return a.type === 'controlHub' ? -1 : 1;
      return String(a.data.name ?? a.id).localeCompare(String(b.data.name ?? b.id), 'pt-BR', {
        numeric: true,
      });
    });
}

/** Reposiciona hubs em linha e cada componente junto da sua porta. */
export function arrangeNodes(nodes: Node[]): Node[] {
  const hubs = orderedHubs(nodes);
  const hubPositions = new Map<string, XY>();
  hubs.forEach((hub, index) => hubPositions.set(hub.id, hubPosition(index)));

  return nodes.map((node) => {
    const hubPos = hubPositions.get(node.id);
    if (hubPos) return { ...node, position: hubPos };
    if (isActuatorNode(node)) {
      const parent = hubPositions.get(String(node.data.hubId ?? ''));
      if (!parent) return node;
      const type = node.type === 'servo' ? 'servo' : 'motor';
      return { ...node, position: componentPosition(parent, type, Number(node.data.port ?? 0)) };
    }
    return node;
  });
}
