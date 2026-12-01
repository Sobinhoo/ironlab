// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import {
  LIBRARY_KEY,
  STORAGE_KEY,
  cloneProjectAs,
  coerceProject,
  loadLibrary,
  loadProject,
  saveProject,
  upsertLibrary,
  type SavedProject,
} from './projectStorage';

function project(id: string, name: string, updatedAt = '2026-11-01T10:00:00.000Z'): SavedProject {
  return {
    schemaVersion: 1,
    robot: { id, name, createdAt: '2026-10-01T10:00:00.000Z', updatedAt },
    ftcConfigurationName: null,
    nodes: [{ id: 'control-hub', type: 'controlHub', position: { x: 0, y: 0 }, data: {}, selected: true, dragging: false }],
    edges: [],
    actuators: {},
  };
}

beforeEach(() => localStorage.clear());

describe('coerceProject', () => {
  it('aceita projetos antigos sem histórico de atuadores', () => {
    const legacy = { schemaVersion: 1, robot: { id: 'r1' }, nodes: [], edges: [] };
    expect(coerceProject(legacy)).toMatchObject({ robot: { id: 'r1', name: 'Robô sem nome' }, actuators: {}, ftcConfigurationName: null });
  });

  it('recusa versões e formatos incompatíveis', () => {
    expect(coerceProject({ schemaVersion: 2, robot: { id: 'x' }, nodes: [], edges: [] })).toBeNull();
    expect(coerceProject('texto')).toBeNull();
  });
});

describe('salvamento', () => {
  it('remove estado transitório do React Flow ao salvar', () => {
    saveProject(project('r1', 'A'));
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    expect(stored.nodes[0]).not.toHaveProperty('selected');
    expect(stored.nodes[0]).not.toHaveProperty('dragging');
    expect(loadProject()?.robot.name).toBe('A');
  });
});

describe('biblioteca', () => {
  it('upsert mantém um item por robô, mais recente primeiro', () => {
    let items = upsertLibrary([], project('r1', 'A'));
    items = upsertLibrary(items, project('r2', 'B'));
    items = upsertLibrary(items, project('r1', 'A renomeado'));
    expect(items.map((item) => item.name)).toEqual(['A renomeado', 'B']);
  });

  it('migra itens antigos e remove duplicatas', () => {
    localStorage.setItem(
      LIBRARY_KEY,
      JSON.stringify([
        { id: 'r1', name: 'velho', updatedAt: '2026-01-01', project: project('r1', 'velho', '2026-01-01T00:00:00.000Z') },
        { id: 'r1', name: 'novo', updatedAt: '2026-02-01', project: project('r1', 'novo', '2026-02-01T00:00:00.000Z') },
        { id: 'quebrado', project: { schemaVersion: 1 } },
      ])
    );
    expect(loadLibrary().map((item) => item.name)).toEqual(['novo']);
  });

  it('cópias recebem nova identidade', () => {
    const copy = cloneProjectAs(project('r1', 'A'), 'A (cópia)');
    expect(copy.robot.id).not.toBe('r1');
    expect(copy.robot.name).toBe('A (cópia)');
  });
});
