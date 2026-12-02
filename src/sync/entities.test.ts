import { describe, expect, it } from 'vitest';
import type { SavedProject } from '../utils/projectStorage';
import {
  applyChanges,
  createMergePatch,
  diffEntities,
  fromEntities,
  mergePatch,
  rebase,
  toEntities,
  type EntityMap,
} from './entities';

function project(): SavedProject {
  return {
    schemaVersion: 4,
    robot: { id: 'robot-1', name: 'IronHide', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-02T00:00:00.000Z' },
    ftcConfigurationName: 'config A',
    nodes: [
      { id: 'control-hub', type: 'controlHub', position: { x: 0, y: 0 }, data: { hubId: 'control-hub', name: 'Control Hub' } },
      { id: 'm1', type: 'motor', position: { x: 10, y: 20 }, data: { name: 'frontLeft', port: 0 }, selected: true, dragging: false },
    ],
    edges: [{ id: 'e1', source: 'control-hub', target: 'm1', selected: true }],
    actuators: {
      m1: {
        actuatorId: 'm1',
        encoder: { enabled: true, ticksPerRevolution: 28 },
        telemetry: [],
        maintenance: [
          { id: 'r1', createdAt: '2026-01-03T00:00:00.000Z', type: 'problem', title: 'Ruído', description: '', status: 'open' },
        ],
      },
    },
  } as SavedProject;
}

describe('mergePatch (RFC 7386)', () => {
  it('mescla objetos, substitui valores e apaga com null', () => {
    expect(mergePatch({ a: 1, b: { c: 1, d: 2 } }, { b: { c: 3, d: null }, e: [1] })).toEqual({ a: 1, b: { c: 3 }, e: [1] });
  });

  it('createMergePatch gera o mínimo para ir de A a B', () => {
    const a = { name: 'x', data: { port: 0, label: 'a' }, list: [1, 2] };
    const b = { name: 'x', data: { port: 1 }, list: [1, 2], extra: true };
    const patch = createMergePatch(a, b);
    expect(patch).toEqual({ data: { port: 1, label: null }, extra: true });
    expect(mergePatch(a, patch)).toEqual(b);
  });
});

describe('toEntities / fromEntities', () => {
  it('ida e volta preserva o projeto, sem campos transitórios', () => {
    const p = project();
    const back = fromEntities(toEntities(p), p.robot);
    expect(back.nodes[1]).toEqual({ id: 'm1', type: 'motor', position: { x: 10, y: 20 }, data: { name: 'frontLeft', port: 0 } });
    expect(back.edges).toEqual([{ id: 'e1', source: 'control-hub', target: 'm1' }]);
    expect(back.actuators.m1.maintenance[0].title).toBe('Ruído');
    expect(back.ftcConfigurationName).toBe('config A');
    expect(back.robot.name).toBe('IronHide');
  });

  it('registros de manutenção viram entidades separadas', () => {
    const keys = Object.keys(toEntities(project())).sort();
    expect(keys).toEqual(['actuator:m1', 'edge:e1', 'meta:robot', 'node:control-hub', 'node:m1', 'record:r1']);
  });
});

describe('diffEntities', () => {
  it('só envia o que mudou', () => {
    const before = toEntities(project());
    const p = project();
    p.nodes[1] = { ...p.nodes[1], position: { x: 99, y: 20 }, selected: false };
    const ops = diffEntities(before, toEntities(p));
    expect(ops).toEqual([{ kind: 'node', id: 'm1', op: 'patch', patch: { position: { x: 99 } } }]);
  });

  it('detecta criação e exclusão', () => {
    const before = toEntities(project());
    const p = project();
    p.edges = [];
    p.actuators.m1.maintenance.push({ id: 'r2', createdAt: 'x', type: 'inspection', title: 'Ok', description: '', status: 'resolved' });
    const ops = diffEntities(before, toEntities(p));
    expect(ops).toContainEqual({ kind: 'edge', id: 'e1', op: 'delete' });
    expect(ops.find((o) => o.id === 'r2')).toMatchObject({ kind: 'record', op: 'patch' });
  });
});

describe('convergência', () => {
  it('edições concorrentes em campos diferentes do mesmo nó se combinam', () => {
    const base = toEntities(project());
    const a = project();
    a.nodes[1] = { ...a.nodes[1], position: { x: 50, y: 20 } };
    const b = project();
    b.nodes[1] = { ...b.nodes[1], data: { ...b.nodes[1].data, name: 'leftFront' } };
    // Servidor aplica A e depois B, cada um sobre o estado atual.
    let server: EntityMap = applyChanges(base, diffEntities(base, toEntities(a)));
    server = applyChanges(server, diffEntities(base, toEntities(b)));
    expect(server['node:m1']).toMatchObject({ position: { x: 50, y: 20 }, data: { name: 'leftFront', port: 0 } });
  });

  it('exclusão vence edição concorrente', () => {
    const base = toEntities(project());
    const del = applyChanges(base, [{ kind: 'node', id: 'm1', op: 'delete' }]);
    const after = applyChanges(del, [{ kind: 'node', id: 'm1', op: 'patch', patch: { position: { x: 1 } } }], { deleted: new Set(['node:m1']) });
    expect(after['node:m1']).toBeUndefined();
  });

  it('rebase: edição local pendente sobrevive a mudança remota em outro campo', () => {
    const shadow = toEntities(project());
    const local = project();
    local.nodes[1] = { ...local.nodes[1], data: { ...local.nodes[1].data, name: 'meu nome' } };
    const remote = applyChanges(shadow, [{ kind: 'node', id: 'm1', op: 'patch', patch: { position: { x: 300 } } }]);
    const merged = rebase(shadow, toEntities(local), remote);
    expect(merged['node:m1']).toMatchObject({ position: { x: 300, y: 20 }, data: { name: 'meu nome' } });
  });

  it('rebase: entidade apagada remotamente some mesmo com edição local', () => {
    const shadow = toEntities(project());
    const local = project();
    local.nodes[1] = { ...local.nodes[1], position: { x: 5, y: 5 } };
    const remote = applyChanges(shadow, [{ kind: 'node', id: 'm1', op: 'delete' }]);
    expect(rebase(shadow, toEntities(local), remote)['node:m1']).toBeUndefined();
  });
});
