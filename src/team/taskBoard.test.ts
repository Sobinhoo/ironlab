import { describe, expect, it } from 'vitest';
import {
  boardSummary,
  compareTasks,
  dueLabel,
  dueState,
  filterTasks,
  groupByStatus,
  trimTasksForCache,
  upsertTask,
} from './taskBoard';
import type { Task } from './teamWorkApi';

let seq = 0;
function task(patch: Partial<Task> = {}): Task {
  seq += 1;
  const created = `2026-11-${String(10 + (seq % 18)).padStart(2, '0')}T12:00:00Z`;
  return {
    id: `t${seq}`,
    title: `Tarefa ${seq}`,
    details: '',
    status: 'todo',
    priority: 'normal',
    area: 'geral',
    assignee_id: null,
    assignee_name: null,
    due_on: null,
    created_by: 'u1',
    created_by_name: 'Ana',
    created_at: created,
    updated_at: created,
    updated_by_name: null,
    done_at: null,
    ...patch,
  };
}

const today = '2026-12-04';

describe('prazo das tarefas', () => {
  it('classifica atrasada, hoje, em breve e depois', () => {
    expect(dueState(task({ due_on: '2026-12-03' }), today)).toBe('overdue');
    expect(dueState(task({ due_on: '2026-12-04' }), today)).toBe('today');
    expect(dueState(task({ due_on: '2026-12-07' }), today)).toBe('soon');
    expect(dueState(task({ due_on: '2026-12-08' }), today)).toBe('later');
  });

  it('concluídas e sem prazo não têm situação nem rótulo', () => {
    expect(dueState(task({ due_on: '2026-12-01', status: 'done', done_at: '2026-12-02T10:00:00Z' }), today)).toBeNull();
    expect(dueState(task(), today)).toBeNull();
    expect(dueLabel(task({ due_on: '2026-12-01', status: 'done', done_at: '2026-12-02T10:00:00Z' }), today)).toBeNull();
    expect(dueLabel(task(), today)).toBeNull();
  });

  it('usa o mesmo texto dos lembretes do mapa', () => {
    expect(dueLabel(task({ due_on: '2026-12-03' }), today)).toBe('Atrasada desde ontem');
    expect(dueLabel(task({ due_on: '2026-11-30' }), today)).toBe('Atrasada há 4 dias');
    expect(dueLabel(task({ due_on: '2026-12-04' }), today)).toBe('Vence hoje');
    expect(dueLabel(task({ due_on: '2026-12-05' }), today)).toBe('Vence amanhã');
    expect(dueLabel(task({ due_on: '2027-01-15' }), today)).toBe('Vence em 15/01/2027');
  });
});

describe('ordem do quadro', () => {
  it('abertas: prioridade, depois prazo (sem prazo por último), depois a mais antiga', () => {
    const low = task({ priority: 'low', due_on: '2026-12-05' });
    const highLate = task({ priority: 'high', due_on: '2026-12-20' });
    const highSoon = task({ priority: 'high', due_on: '2026-12-06' });
    const normalNoDue = task({ created_at: '2026-11-01T00:00:00Z' });
    const normalDue = task({ due_on: '2026-12-30' });
    const normalOld = task({ created_at: '2026-10-01T00:00:00Z' });
    const sorted = [low, normalNoDue, highLate, normalDue, highSoon, normalOld].sort(compareTasks);
    expect(sorted.map((t) => t.id)).toEqual([highSoon, highLate, normalDue, normalOld, normalNoDue, low].map((t) => t.id));
  });

  it('concluídas: a mais recente primeiro', () => {
    const a = task({ status: 'done', done_at: '2026-12-01T10:00:00Z' });
    const b = task({ status: 'done', done_at: '2026-12-03T10:00:00Z' });
    const c = task({ status: 'done', done_at: '2026-12-02T10:00:00Z', priority: 'high' });
    expect([a, b, c].sort(compareTasks).map((t) => t.id)).toEqual([b.id, c.id, a.id]);
  });

  it('separa as colunas e ignora coluna desconhecida', () => {
    const groups = groupByStatus([
      task({ status: 'doing' }),
      task(),
      task({ status: 'done', done_at: '2026-12-01T00:00:00Z' }),
      task({ status: 'arquivada' as Task['status'] }),
    ]);
    expect(groups.todo).toHaveLength(1);
    expect(groups.doing).toHaveLength(1);
    expect(groups.done).toHaveLength(1);
  });
});

describe('filtros e resumo', () => {
  const mine = task({ title: 'Trocar o servo da garra', area: 'mecanica', assignee_id: 'u2', assignee_name: 'Bia' });
  const other = task({ title: 'Ajustar o autônomo', area: 'programacao', details: 'Usar RUN_TO_POSITION' });
  const all = [mine, other];

  it('"Comigo" mostra só as tarefas da pessoa', () => {
    expect(filterTasks(all, { mineOf: 'u2', area: 'all', query: '' })).toEqual([mine]);
  });

  it('filtra por área', () => {
    expect(filterTasks(all, { mineOf: null, area: 'programacao', query: '' })).toEqual([other]);
  });

  it('a busca ignora acentos e maiúsculas e olha detalhes, pessoas e área', () => {
    expect(filterTasks(all, { mineOf: null, area: 'all', query: 'AUTONOMO' })).toEqual([other]);
    expect(filterTasks(all, { mineOf: null, area: 'all', query: 'run_to' })).toEqual([other]);
    expect(filterTasks(all, { mineOf: null, area: 'all', query: 'bia' })).toEqual([mine]);
    expect(filterTasks(all, { mineOf: null, area: 'all', query: 'mecânica' })).toEqual([mine]);
  });

  it('resume abertas, atrasadas e as da pessoa', () => {
    const list = [
      task({ due_on: '2026-12-01' }),
      task({ status: 'doing', assignee_id: 'u2' }),
      task({ status: 'done', done_at: '2026-12-01T00:00:00Z', assignee_id: 'u2', due_on: '2026-11-01' }),
    ];
    expect(boardSummary(list, today, 'u2')).toEqual({ open: 2, overdue: 1, mine: 1 });
  });
});

describe('cópia local e atualização', () => {
  it('guarda todas as abertas e só as 60 concluídas mais recentes', () => {
    const open = [task(), task({ status: 'doing' })];
    const done = Array.from({ length: 70 }, (_, i) =>
      task({ status: 'done', done_at: new Date(Date.UTC(2026, 10, 1) + i * 3_600_000).toISOString() })
    );
    const trimmed = trimTasksForCache([...open, ...done]);
    expect(trimmed).toHaveLength(62);
    expect(trimmed.filter((t) => t.status !== 'done')).toHaveLength(2);
    // As 10 mais antigas ficaram de fora.
    expect(trimmed.some((t) => t.id === done[0].id)).toBe(false);
    expect(trimmed.some((t) => t.id === done[69].id)).toBe(true);
  });

  it('upsert substitui pelo id ou acrescenta', () => {
    const a = task();
    const b = task();
    const changed = { ...a, title: 'Novo título' };
    expect(upsertTask([a, b], changed)).toEqual([changed, b]);
    const c = task();
    expect(upsertTask([a], c)).toEqual([a, c]);
  });
});
