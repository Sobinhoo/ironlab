import { describe, expect, it } from 'vitest';
import type { Node } from '@xyflow/react';
import { CARD_HEIGHT, CARD_WIDTH, HUB_WIDTH, arrangeNodes, componentPosition, hubPosition } from './mapLayout';

function overlaps(a: { x: number; y: number }, b: { x: number; y: number }) {
  return a.x < b.x + CARD_WIDTH && b.x < a.x + CARD_WIDTH && a.y < b.y + CARD_HEIGHT && b.y < a.y + CARD_HEIGHT;
}

describe('mapLayout', () => {
  it('não sobrepõe os cartões de servo (bug da versão anterior)', () => {
    const hub = hubPosition(0);
    const servos = [0, 1, 2, 3, 4, 5].map((port) => componentPosition(hub, 'servo', port));
    for (let i = 0; i < servos.length; i++) {
      for (let j = i + 1; j < servos.length; j++) expect(overlaps(servos[i], servos[j])).toBe(false);
    }
  });

  it('não sobrepõe os motores entre si e deixa espaço para o cabo até o hub', () => {
    const hub = hubPosition(0);
    const motors = [0, 1, 2, 3].map((port) => componentPosition(hub, 'motor', port));
    for (let i = 1; i < motors.length; i++) expect(overlaps(motors[i - 1], motors[i])).toBe(false);
    expect(motors[0].x + CARD_WIDTH).toBeLessThan(hub.x - 40);
  });

  it('os motores do hub seguinte não invadem o hub anterior', () => {
    const second = componentPosition(hubPosition(1), 'motor', 0);
    expect(second.x).toBeGreaterThan(hubPosition(0).x + HUB_WIDTH);
  });

  it('organiza hubs em linha e componentes junto das portas', () => {
    const nodes: Node[] = [
      { id: 'expansion-hub-2', type: 'expansionHub', position: { x: 0, y: 0 }, data: { name: 'Expansion Hub 2' } },
      { id: 'control-hub', type: 'controlHub', position: { x: 999, y: 999 }, data: { name: 'Control Hub' } },
      { id: 'm', type: 'motor', position: { x: 5, y: 5 }, data: { hubId: 'expansion-hub-2', port: 3 } },
    ];
    const arranged = arrangeNodes(nodes);
    expect(arranged.find((n) => n.id === 'control-hub')?.position).toEqual(hubPosition(0));
    expect(arranged.find((n) => n.id === 'expansion-hub-2')?.position).toEqual(hubPosition(1));
    expect(arranged.find((n) => n.id === 'm')?.position).toEqual(componentPosition(hubPosition(1), 'motor', 3));
  });
});
