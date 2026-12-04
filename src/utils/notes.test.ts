import { describe, expect, it } from 'vitest';
import type { Node } from '@xyflow/react';
import {
  createNoteNode,
  daysBetween,
  dueLabel,
  dueState,
  noteData,
  openNotesByTarget,
  patchNote,
  reminderCounts,
  sortedNotes,
  todayKey,
} from './notes';

const author = { id: 'u1', name: 'Ana' };

describe('notas do mapa', () => {
  it('cria nota com dados mínimos e identidade própria', () => {
    const a = createNoteNode({ x: 10, y: 20 }, { text: 'Trocar cabo do M2' }, author, new Date('2026-12-04T12:00:00Z'));
    const b = createNoteNode({ x: 0, y: 0 }, {});
    expect(a.type).toBe('note');
    expect(a.id).not.toBe(b.id);
    expect(noteData(a)).toEqual({ text: 'Trocar cabo do M2', color: 'yellow', author, createdAt: '2026-12-04T12:00:00.000Z' });
  });

  it('limita o tamanho do texto e ignora data inválida', () => {
    const note = createNoteNode({ x: 0, y: 0 }, { text: 'x'.repeat(900), dueDate: '04/12/2026' });
    expect(noteData(note).text).toHaveLength(600);
    expect(noteData(note).dueDate).toBeUndefined();
  });

  it('alteração remove campos vazios e registra quem mudou', () => {
    const base = noteData(createNoteNode({ x: 0, y: 0 }, { text: 'a', targetId: 'n1', dueDate: '2026-12-10' }));
    const next = patchNote(base, { targetId: '', dueDate: '', done: true, color: 'blue' }, author, new Date('2026-12-05T00:00:00Z'));
    expect(next.targetId).toBeUndefined();
    expect(next.dueDate).toBeUndefined();
    expect(next.done).toBe(true);
    expect(next.color).toBe('blue');
    expect(next.updatedBy).toEqual(author);
    expect(patchNote(next, { done: false }).done).toBeUndefined();
  });

  it('dados corrompidos viram padrões seguros', () => {
    const node = { id: 'note-x', type: 'note', position: { x: 0, y: 0 }, data: { text: 5, color: 'roxo', dueDate: 'amanhã' } } as unknown as Node;
    expect(noteData(node)).toMatchObject({ text: '', color: 'yellow' });
    expect(noteData(node).dueDate).toBeUndefined();
  });

  it('calcula dias e situação do lembrete', () => {
    expect(daysBetween('2026-12-04', '2026-12-04')).toBe(0);
    expect(daysBetween('2026-12-04', '2027-01-03')).toBe(30);
    expect(daysBetween('2026-03-01', '2026-02-28')).toBe(-1);
    const today = '2026-12-04';
    expect(dueState({ dueDate: '2026-12-01' }, today)).toBe('overdue');
    expect(dueState({ dueDate: '2026-12-04' }, today)).toBe('today');
    expect(dueState({ dueDate: '2026-12-06' }, today)).toBe('soon');
    expect(dueState({ dueDate: '2026-12-20' }, today)).toBe('later');
    expect(dueState({}, today)).toBe('none');
    expect(dueState({ dueDate: '2026-12-01', done: true }, today)).toBe('done');
  });

  it('textos do lembrete', () => {
    const today = '2026-12-04';
    expect(dueLabel({ dueDate: '2026-12-01' }, today)).toBe('Atrasada há 3 dias');
    expect(dueLabel({ dueDate: '2026-12-03' }, today)).toBe('Atrasada desde ontem');
    expect(dueLabel({ dueDate: '2026-12-04' }, today)).toBe('Vence hoje');
    expect(dueLabel({ dueDate: '2026-12-05' }, today)).toBe('Vence amanhã');
    expect(dueLabel({ dueDate: '2026-12-25' }, today)).toBe('Vence em 25/12/2026');
    expect(dueLabel({}, today)).toBe('');
  });

  it('conta lembretes abertos, atrasados e de hoje; ordena atrasados primeiro', () => {
    const today = '2026-12-04';
    const mk = (text: string, dueDate?: string, done?: boolean, targetId?: string) => {
      const node = createNoteNode({ x: 0, y: 0 }, { text, dueDate, targetId });
      if (done) node.data = { ...node.data, done: true };
      return node;
    };
    const nodes: Node[] = [
      mk('depois', '2026-12-30', false, 'm1'),
      mk('hoje', '2026-12-04', false, 'm1'),
      mk('feita', '2026-12-01', true, 'm1'),
      mk('atrasada', '2026-12-02', false, 'm2'),
      mk('sem data'),
      { id: 'control-hub', type: 'controlHub', position: { x: 0, y: 0 }, data: {} },
    ];
    expect(reminderCounts(nodes, today)).toEqual({ open: 4, overdue: 1, today: 1 });
    expect(sortedNotes(nodes, today).map((n) => n.data.text)).toEqual(['atrasada', 'hoje', 'depois', 'sem data', 'feita']);
    expect(Object.fromEntries(openNotesByTarget(nodes))).toEqual({ m1: 2, m2: 1 });
  });

  it('data local de hoje', () => {
    expect(todayKey(new Date(2026, 0, 5, 23, 30))).toBe('2026-01-05');
  });
});
